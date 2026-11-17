import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  studentSemester,
  type NominalRollData,
  type NominalRollFilter,
  type NominalRollSaveInput,
  type NominalRollScreen,
  type RegistrationKind,
  type RollStudent,
} from '@ems/shared';
import type { ExamCycle, Student } from '../generated/prisma/client.js';
import { sameRegulation, toCycleOption, toRollSubject } from './nominal-roll.helpers.js';
import { applicableVersion, loadChain } from '../programmes/versions.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

type DraftEntry = { subjectId: number; kind: RegistrationKind; origin: 'AUTO' | 'MANUAL' };

@Injectable()
export class NominalRollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: filter choices plus the saved roll for the starting filter, in one response. */
  async screen(cycleId?: number, batchYear?: number, branchId?: number): Promise<NominalRollScreen> {
    const [cycles, branches, years] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      this.prisma.programmeVersion.findMany({ distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } }),
    ]);
    const chosenCycle = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const chosenBranch = branches.find((b) => b.id === branchId)?.id ?? branches[0]?.id ?? null;
    const data = await this.load({ cycleId: chosenCycle?.id ?? null, batchYear: batchYear ?? null, branchId: chosenBranch });
    return { ...data, academicYears: years.map((y) => y.academicYear), cycles: cycles.map(toCycleOption), branches };
  }

  /** The saved roll for a cycle, batch and branch (or an empty one). The batch defaults to the newest one in the branch. */
  async load(filter: NominalRollFilter): Promise<NominalRollData> {
    const batches = await this.batchesOf(filter.branchId);
    const batchYear = filter.batchYear ?? this.defaultBatch(batches, filter.cycleId, await this.cycleYear(filter.cycleId));
    const resolved: NominalRollFilter = { ...filter, batchYear };
    const empty: NominalRollData = { filter: resolved, batches, saved: true, exists: false, version: null, students: [], subjects: [] };
    if (filter.cycleId === null || filter.branchId === null || batchYear === null) return empty;

    const cycle = await this.prisma.examCycle.findUnique({ where: { id: filter.cycleId } });
    if (!cycle) return empty;
    const roll = await this.prisma.nominalRoll.findUnique({
      where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear, branchId: filter.branchId } },
      include: {
        students: { include: { student: true, subjects: true }, orderBy: [{ student: { section: 'asc' } }, { student: { rollNo: 'asc' } }, { student: { admissionNo: 'asc' } }] },
      },
    });
    if (!roll) return empty;

    const students: DraftStudent[] = roll.students.map((rs) => ({
      student: rs.student,
      semesterNo: rs.semesterNo,
      subjects: rs.subjects.map((s) => ({ subjectId: s.subjectId, kind: s.kind, origin: s.origin })),
    }));
    return { ...(await this.assemble(cycle, filter.branchId, students, resolved, batches)), saved: true, exists: true, version: roll.updatedAt.toISOString() };
  }

  /**
   * Builds a roll for the cycle without saving it: every active student of the batch and branch, their
   * semester worked out, and the common subjects of that semester ticked as regular. Subjects a person
   * added by hand to the saved roll are kept. A supplementary cycle starts with no regular subjects.
   */
  async auto(filter: NominalRollFilter): Promise<NominalRollData> {
    if (filter.cycleId === null || filter.branchId === null || filter.batchYear === null) {
      throw new BadRequestException('Choose the exam cycle, batch and programme / branch first.');
    }
    const cycle = await this.requireCycle(filter.cycleId);
    const batches = await this.batchesOf(filter.branchId);
    const semesters = await this.programmeSemesters(filter.branchId, filter.batchYear);

    const [students, saved] = await Promise.all([
      this.prisma.student.findMany({
        where: { academicYear: filter.batchYear, branchId: filter.branchId, status: 'ALIVE' },
        orderBy: [{ section: 'asc' }, { rollNo: 'asc' }, { admissionNo: 'asc' }],
      }),
      this.prisma.nominalRoll.findUnique({
        where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear: filter.batchYear, branchId: filter.branchId } },
        include: { students: { include: { subjects: true } } },
      }),
    ]);
    const manualByStudent = new Map<number, DraftEntry[]>();
    for (const rs of saved?.students ?? []) {
      manualByStudent.set(rs.studentId, rs.subjects.filter((s) => s.origin === 'MANUAL').map((s) => ({ subjectId: s.subjectId, kind: s.kind, origin: s.origin })));
    }

    const offered = await this.prisma.subject.findMany({
      where: { branchId: filter.branchId, academicYear: cycle.year },
      orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
    });

    // Subject swaps that are still active replace the subject the student was due to take.
    const swaps = await this.prisma.studentSubjectChange.findMany({ where: { cycleId: cycle.id, status: 'ACTIVE', studentId: { in: students.map((s) => s.id) } } });
    const swapsByStudent = new Map<number, typeof swaps>();
    for (const w of swaps) swapsByStudent.set(w.studentId, [...(swapsByStudent.get(w.studentId) ?? []), w]);

    const draft: DraftStudent[] = [];
    for (const student of students) {
      const semesterNo = studentSemester(cycle, filter.batchYear, student.semesterAdmitted);
      // A student whose programme has already finished, or has not started, is not on this roll.
      if (semesterNo < 1 || (semesters !== null && semesterNo > semesters)) continue;
      const subjects: DraftEntry[] = [];
      if (cycle.term === 'END_SEMESTER') {
        for (const s of offered) {
          if (s.semesterNo === semesterNo && s.subjectType === 'COMMON' && sameRegulation(s.regulation, student.regulation)) {
            subjects.push({ subjectId: s.id, kind: 'REGULAR', origin: 'AUTO' });
          }
        }
      }
      for (const w of swapsByStudent.get(student.id) ?? []) {
        const at = subjects.findIndex((x) => x.subjectId === w.actualSubjectId);
        if (at >= 0) subjects.splice(at, 1);
        if (!subjects.some((x) => x.subjectId === w.changedSubjectId)) subjects.push({ subjectId: w.changedSubjectId, kind: 'REGULAR', origin: 'AUTO' });
      }
      for (const kept of manualByStudent.get(student.id) ?? []) {
        if (!subjects.some((x) => x.subjectId === kept.subjectId)) subjects.push(kept);
      }
      draft.push({ student, semesterNo, subjects });
    }
    const resolved: NominalRollFilter = { ...filter };
    return { ...(await this.assemble(cycle, filter.branchId, draft, resolved, batches)), saved: false, exists: saved !== null, version: saved?.updatedAt.toISOString() ?? null };
  }

  /** Saves the whole roll in one transaction, replacing what was stored for this cycle, batch and branch. */
  async save(input: NominalRollSaveInput, actorId: number): Promise<NominalRollData> {
    const cycle = await this.requireCycle(input.cycleId);
    const branch = await this.prisma.programme.findUnique({ where: { id: input.branchId } });
    if (branch?.kind !== 'BRANCH') throw new BadRequestException('Choose a branch');

    const studentIds = input.students.map((s) => s.studentId);
    const students = await this.prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, academicYear: true, branchId: true } });
    const byId = new Map(students.map((s) => [s.id, s]));
    for (const id of studentIds) {
      const s = byId.get(id);
      if (!s) throw new BadRequestException('A student on the roll no longer exists. Reload the screen.');
      if (s.academicYear !== input.batchYear || s.branchId !== input.branchId) {
        throw new BadRequestException('A student on the roll has moved to another batch or branch. Reload the screen.');
      }
    }
    const subjectIds = [...new Set(input.students.flatMap((s) => s.subjects.map((x) => x.subjectId)))];
    const found = await this.prisma.subject.count({ where: { id: { in: subjectIds } } });
    if (found !== subjectIds.length) throw new BadRequestException('A subject on the roll no longer exists. Reload the screen.');

    // Refuse the save when someone else has changed the roll since this person opened it.
    const current = await this.prisma.nominalRoll.findUnique({
      where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear: input.batchYear, branchId: input.branchId } },
      select: { updatedAt: true },
    });
    if ((current?.updatedAt.toISOString() ?? null) !== input.version) {
      throw new ConflictException('This roll was changed by someone else after you opened it. Reload the screen to see their changes, then make yours again.');
    }

    let registrations = 0;
    await this.prisma.$transaction(async (tx) => {
      const roll = await tx.nominalRoll.upsert({
        where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear: input.batchYear, branchId: input.branchId } },
        create: { cycleId: cycle.id, batchYear: input.batchYear, branchId: input.branchId, generatedById: actorId },
        update: { generatedAt: new Date(), generatedById: actorId },
      });
      await tx.nominalRollStudent.deleteMany({ where: { rollId: roll.id } });
      const created = await tx.nominalRollStudent.createManyAndReturn({
        data: input.students.map((s) => ({ rollId: roll.id, studentId: s.studentId, semesterNo: s.semesterNo })),
        select: { id: true, studentId: true },
      });
      const rollStudentId = new Map(created.map((c) => [c.studentId, c.id]));
      const rows = input.students.flatMap((s) =>
        s.subjects.map((x) => ({ rollStudentId: rollStudentId.get(s.studentId) as number, subjectId: x.subjectId, kind: x.kind, origin: x.origin })),
      );
      registrations = rows.length;
      if (rows.length) await tx.nominalRollSubject.createMany({ data: rows });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'NOMINAL_ROLL_SAVED',
          entity: 'nominal_roll',
          entityId: String(roll.id),
          details: { cycleId: cycle.id, batchYear: input.batchYear, branchId: input.branchId, students: input.students.length, registrations },
        },
      });
    });
    return this.load({ cycleId: input.cycleId, batchYear: input.batchYear, branchId: input.branchId });
  }

  /* ---------- helpers ---------- */

  private async requireCycle(id: number): Promise<ExamCycle> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return cycle;
  }

  private async cycleYear(cycleId: number | null): Promise<number | null> {
    if (cycleId === null) return null;
    return (await this.prisma.examCycle.findUnique({ where: { id: cycleId }, select: { year: true } }))?.year ?? null;
  }

  private async batchesOf(branchId: number | null): Promise<number[]> {
    if (branchId === null) return [];
    const rows = await this.prisma.student.findMany({ where: { branchId }, distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } });
    return rows.map((r) => r.academicYear);
  }

  /** The newest batch that has already started by the cycle's year, otherwise the newest batch there is. */
  private defaultBatch(batches: number[], cycleId: number | null, cycleYear: number | null): number | null {
    if (batches.length === 0 || cycleId === null) return batches[0] ?? null;
    return batches.find((b) => cycleYear === null || b <= cycleYear) ?? batches[0] ?? null;
  }

  /** The number of semesters of the programme level above this branch (as set for the batch's academic year), when it is set. */
  private async programmeSemesters(branchId: number, batchYear: number): Promise<number | null> {
    const level = (await loadChain(this.prisma, branchId)).find((n) => n.kind === 'LEVEL');
    return (level && applicableVersion(level.versions, batchYear)?.semesters) ?? null;
  }

  /**
   * Turns students and their registrations into the screen payload: which subjects each student can be
   * registered for (their semester and regulation) and the details of every subject mentioned.
   */
  private async assemble(
    cycle: ExamCycle,
    branchId: number,
    students: DraftStudent[],
    filter: NominalRollFilter,
    batches: number[],
  ): Promise<NominalRollData> {
    const semesters = [...new Set(students.map((s) => s.semesterNo))];
    const offered = semesters.length
      ? await this.prisma.subject.findMany({
          where: { branchId, academicYear: cycle.year, semesterNo: { in: semesters } },
          orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
        })
      : [];
    const extraIds = [...new Set(students.flatMap((s) => s.subjects.map((x) => x.subjectId)))].filter((id) => !offered.some((o) => o.id === id));
    const extra = extraIds.length ? await this.prisma.subject.findMany({ where: { id: { in: extraIds } } }) : [];

    const rollStudents: RollStudent[] = students.map((s) => ({
      studentId: s.student.id,
      registerNo: s.student.registerNo ?? '',
      admissionNo: s.student.admissionNo,
      name: s.student.name,
      semesterNo: s.semesterNo,
      candidateIds: offered.filter((o) => o.semesterNo === s.semesterNo && sameRegulation(o.regulation, s.student.regulation)).map((o) => o.id),
      subjects: s.subjects,
    }));
    return {
      filter,
      batches,
      saved: true,
      exists: false,
      version: null,
      students: rollStudents,
      subjects: [...offered, ...extra].map(toRollSubject),
    };
  }
}

interface DraftStudent {
  student: Student;
  semesterNo: number;
  subjects: DraftEntry[];
}
