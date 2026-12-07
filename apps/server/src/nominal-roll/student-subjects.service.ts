import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  studentSemester,
  type NominalRollFilter,
  type RegisteredSubject,
  type RollSubject,
  type StudentLite,
  type StudentSubjectsList,
  type StudentSubjectsSaveInput,
  type StudentSubjectsScreen,
  type StudentSubjectsView,
  type SubjectChangeInput,
  type SubjectChangeView,
} from '@ems/shared';
import type { ExamCycle, Prisma, Student, StudentSubjectChange, Subject } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { sameRegulation, toCycleOption, toRollSubject } from './nominal-roll.helpers.js';

const toLite = (s: Pick<Student, 'id' | 'registerNo' | 'admissionNo' | 'name'>): StudentLite => ({
  id: s.id,
  registerNo: s.registerNo ?? '',
  admissionNo: s.admissionNo,
  name: s.name,
});

type ChangeWithSubjects = StudentSubjectChange & { actualSubject: Subject; changedSubject: Subject };

const toChangeView = (c: ChangeWithSubjects): SubjectChangeView => ({
  id: c.id,
  semesterNo: c.semesterNo,
  actual: toRollSubject(c.actualSubject),
  changed: toRollSubject(c.changedSubject),
  status: c.status,
  remarks: c.remarks,
  createdAt: c.createdAt.toISOString(),
  cancelledAt: c.cancelledAt?.toISOString() ?? null,
});

/**
 * One student's subjects for an exam cycle: what they can register for, what they have, and subject swaps.
 * Everything here reads and writes the same stored nominal roll as the Nominal Roll screen.
 */
@Injectable()
export class StudentSubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: filter choices, the students for the starting filter, and the first student's subjects, in one response. */
  async screen(cycleId?: number, batchYear?: number, branchId?: number): Promise<StudentSubjectsScreen> {
    const [cycles, branches] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
    ]);
    const chosenCycle = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const chosenBranch = branches.find((b) => b.id === branchId)?.id ?? branches[0]?.id ?? null;
    const list = await this.list({ cycleId: chosenCycle?.id ?? null, batchYear: batchYear ?? null, branchId: chosenBranch });
    return { ...list, cycles: cycles.map(toCycleOption), branches };
  }

  /** The students of a batch and branch, and the first one's subjects. The batch defaults to the newest one that has started. */
  async list(filter: NominalRollFilter): Promise<StudentSubjectsList> {
    const batches = await this.batchesOf(filter.branchId);
    const cycle = filter.cycleId === null ? null : await this.prisma.examCycle.findUnique({ where: { id: filter.cycleId } });
    const batchYear = filter.batchYear ?? batches.find((b) => cycle === null || b <= cycle.year) ?? batches[0] ?? null;
    const resolved: NominalRollFilter = { ...filter, batchYear };
    if (cycle === null || filter.branchId === null || batchYear === null) return { filter: resolved, batches, students: [], selected: null };

    const students = await this.prisma.student.findMany({
      where: { academicYear: batchYear, branchId: filter.branchId },
      orderBy: [{ section: 'asc' }, { rollNo: 'asc' }, { admissionNo: 'asc' }],
    });
    const first = students[0];
    const selected = first ? await this.view(cycle.id, first.id) : null;
    return { filter: resolved, batches, students: students.map(toLite), selected };
  }

  async view(cycleId: number, studentId: number): Promise<StudentSubjectsView> {
    const [cycle, student] = await Promise.all([this.requireCycle(cycleId), this.requireStudent(studentId)]);
    const roll = await this.prisma.nominalRoll.findUnique({
      where: { cycleId_batchYear_branchId: { cycleId, batchYear: student.academicYear, branchId: student.branchId } },
      include: { students: { where: { studentId }, include: { subjects: true } } },
    });
    const rollStudent = roll?.students[0];
    const semesterNo = rollStudent?.semesterNo ?? studentSemester(cycle, student.academicYear, student.semesterAdmitted);

    const offered = await this.prisma.subject.findMany({
      where: { branchId: student.branchId, academicYear: student.academicYear, semesterNo },
      orderBy: [{ serialNo: 'asc' }, { code: 'asc' }],
    });
    const candidates = offered.filter((s) => sameRegulation(s.regulation, student.regulation));

    const entries = rollStudent?.subjects ?? [];
    const registeredSubjects = entries.length ? await this.prisma.subject.findMany({ where: { id: { in: entries.map((e) => e.subjectId) } } }) : [];
    const byId = new Map(registeredSubjects.map((s) => [s.id, s]));
    const registrations: RegisteredSubject[] = entries.flatMap((e) => {
      const subject = byId.get(e.subjectId);
      return subject ? [{ subject: toRollSubject(subject), kind: e.kind, origin: e.origin }] : [];
    });

    const changes = await this.prisma.studentSubjectChange.findMany({
      where: { studentId, cycleId },
      include: { actualSubject: true, changedSubject: true },
      orderBy: { createdAt: 'desc' },
    });

    return {
      student: { ...toLite(student), batchYear: student.academicYear, branchId: student.branchId, branch: (await this.branchName(student.branchId)), status: student.status },
      cycleId,
      semesterNo,
      rollExists: rollStudent !== undefined,
      candidates: candidates.map(toRollSubject),
      registrations,
      changes: changes.map(toChangeView),
    };
  }

  /** Saves this one student's registrations into the stored roll (creating the roll or the student's row when needed). */
  async save(studentId: number, input: StudentSubjectsSaveInput, actorId: number): Promise<StudentSubjectsView> {
    const [cycle, student] = await Promise.all([this.requireCycle(input.cycleId), this.requireStudent(studentId)]);
    await this.assertSubjectsExist(input.subjects.map((s) => s.subjectId));

    await this.prisma.$transaction(async (tx) => {
      const rollStudentId = await this.ensureRollStudent(tx, cycle, student, actorId);
      await tx.nominalRollSubject.deleteMany({ where: { rollStudentId } });
      if (input.subjects.length) {
        await tx.nominalRollSubject.createMany({ data: input.subjects.map((s) => ({ rollStudentId, subjectId: s.subjectId, kind: s.kind, origin: s.origin })) });
      }
      await this.audit(tx, actorId, 'STUDENT_SUBJECTS_SAVED', studentId, { cycleId: cycle.id, subjects: input.subjects.length });
    });
    return this.view(cycle.id, studentId);
  }

  /** Records that a student takes one subject instead of another, and updates the stored roll to match. */
  async recordChange(input: SubjectChangeInput, actorId: number): Promise<StudentSubjectsView> {
    const [cycle, student] = await Promise.all([this.requireCycle(input.cycleId), this.requireStudent(input.studentId)]);
    const [actual, changed] = await Promise.all([
      this.prisma.subject.findUnique({ where: { id: input.actualSubjectId } }),
      this.prisma.subject.findUnique({ where: { id: input.changedSubjectId } }),
    ]);
    if (!actual || !changed) throw new BadRequestException('One of the subjects no longer exists.');

    const existing = await this.prisma.studentSubjectChange.findUnique({
      where: { studentId_cycleId_actualSubjectId: { studentId: student.id, cycleId: cycle.id, actualSubjectId: actual.id } },
    });
    if (existing?.status === 'ACTIVE') throw new ConflictException('This subject has already been swapped for this student. Cancel that change first.');

    const semesterNo = studentSemester(cycle, student.academicYear, student.semesterAdmitted);
    await this.prisma.$transaction(async (tx) => {
      const data = { semesterNo, changedSubjectId: changed.id, status: 'ACTIVE' as const, remarks: input.remarks, createdAt: new Date(), createdById: actorId, cancelledAt: null, cancelledById: null };
      const row = existing
        ? await tx.studentSubjectChange.update({ where: { id: existing.id }, data })
        : await tx.studentSubjectChange.create({ data: { studentId: student.id, cycleId: cycle.id, actualSubjectId: actual.id, ...data } });

      // If the student is already on the stored roll, swap the subject there too.
      const rollStudent = await this.findRollStudent(tx, cycle.id, student);
      if (rollStudent) {
        const had = await tx.nominalRollSubject.findUnique({ where: { rollStudentId_subjectId: { rollStudentId: rollStudent.id, subjectId: actual.id } } });
        await tx.nominalRollSubject.deleteMany({ where: { rollStudentId: rollStudent.id, subjectId: actual.id } });
        await tx.nominalRollSubject.upsert({
          where: { rollStudentId_subjectId: { rollStudentId: rollStudent.id, subjectId: changed.id } },
          create: { rollStudentId: rollStudent.id, subjectId: changed.id, kind: had?.kind ?? 'REGULAR', origin: 'MANUAL' },
          update: {},
        });
        await this.touchRoll(tx, rollStudent.rollId, actorId);
      }
      await this.audit(tx, actorId, 'SUBJECT_CHANGE_RECORDED', student.id, { changeId: row.id, cycleId: cycle.id, actualSubjectId: actual.id, changedSubjectId: changed.id });
    });
    return this.view(cycle.id, student.id);
  }

  /** Cancels a swap: the subject the student was due to take goes back on the roll and the replacement comes off. */
  async cancelChange(id: number, actorId: number): Promise<StudentSubjectsView> {
    const change = await this.prisma.studentSubjectChange.findUnique({ where: { id } });
    if (!change) throw new NotFoundException('That subject change was not found.');
    if (change.status === 'CANCELLED') throw new ConflictException('That subject change has already been cancelled.');
    const student = await this.requireStudent(change.studentId);

    await this.prisma.$transaction(async (tx) => {
      await tx.studentSubjectChange.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledById: actorId } });
      const rollStudent = await this.findRollStudent(tx, change.cycleId, student);
      if (rollStudent) {
        const had = await tx.nominalRollSubject.findUnique({ where: { rollStudentId_subjectId: { rollStudentId: rollStudent.id, subjectId: change.changedSubjectId } } });
        await tx.nominalRollSubject.deleteMany({ where: { rollStudentId: rollStudent.id, subjectId: change.changedSubjectId } });
        await tx.nominalRollSubject.upsert({
          where: { rollStudentId_subjectId: { rollStudentId: rollStudent.id, subjectId: change.actualSubjectId } },
          create: { rollStudentId: rollStudent.id, subjectId: change.actualSubjectId, kind: had?.kind ?? 'REGULAR', origin: 'MANUAL' },
          update: {},
        });
        await this.touchRoll(tx, rollStudent.rollId, actorId);
      }
      await this.audit(tx, actorId, 'SUBJECT_CHANGE_CANCELLED', student.id, { changeId: id, cycleId: change.cycleId });
    });
    return this.view(change.cycleId, student.id);
  }

  /** Subjects of the student's branch (any year) matching what was typed, up to their semester, for arrears, improvements and swaps. */
  async searchSubjects(cycleId: number, studentId: number, query: string): Promise<RollSubject[]> {
    const [cycle, student] = await Promise.all([this.requireCycle(cycleId), this.requireStudent(studentId)]);
    const q = query.trim();
    if (q.length < 2) return [];
    const semesterNo = studentSemester(cycle, student.academicYear, student.semesterAdmitted);
    const rows = await this.prisma.subject.findMany({
      where: {
        branchId: student.branchId,
        semesterNo: { lte: Math.max(semesterNo, 1) },
        OR: [{ code: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }],
      },
      orderBy: [{ academicYear: 'desc' }, { semesterNo: 'asc' }, { code: 'asc' }],
      take: 30,
    });
    return rows.map(toRollSubject);
  }

  /* ---------- helpers ---------- */

  private async requireCycle(id: number): Promise<ExamCycle> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return cycle;
  }

  private async requireStudent(id: number): Promise<Student> {
    const student = await this.prisma.student.findUnique({ where: { id } });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  private async branchName(id: number): Promise<string> {
    return (await this.prisma.programme.findUnique({ where: { id }, select: { name: true } }))?.name ?? '';
  }

  private async batchesOf(branchId: number | null): Promise<number[]> {
    if (branchId === null) return [];
    const rows = await this.prisma.student.findMany({ where: { branchId }, distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } });
    return rows.map((r) => r.academicYear);
  }

  private async assertSubjectsExist(ids: number[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    if ((await this.prisma.subject.count({ where: { id: { in: unique } } })) !== unique.length) {
      throw new BadRequestException('A subject no longer exists. Reload the screen.');
    }
  }

  private findRollStudent(tx: Prisma.TransactionClient, cycleId: number, student: Student) {
    return tx.nominalRollStudent.findFirst({
      where: { studentId: student.id, roll: { cycleId, batchYear: student.academicYear, branchId: student.branchId } },
    });
  }

  /** The student's row on the roll for the cycle, creating the roll and the row if they do not exist yet. */
  private async ensureRollStudent(tx: Prisma.TransactionClient, cycle: ExamCycle, student: Student, actorId: number): Promise<number> {
    const roll = await tx.nominalRoll.upsert({
      where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear: student.academicYear, branchId: student.branchId } },
      create: { cycleId: cycle.id, batchYear: student.academicYear, branchId: student.branchId, generatedById: actorId },
      update: { generatedAt: new Date(), generatedById: actorId },
    });
    const row = await tx.nominalRollStudent.upsert({
      where: { rollId_studentId: { rollId: roll.id, studentId: student.id } },
      create: { rollId: roll.id, studentId: student.id, semesterNo: studentSemester(cycle, student.academicYear, student.semesterAdmitted) },
      update: {},
    });
    return row.id;
  }

  /** Marks the roll as changed, so a person who has it open on the Nominal Roll screen is warned before overwriting this. */
  private touchRoll(tx: Prisma.TransactionClient, rollId: number, actorId: number) {
    return tx.nominalRoll.update({ where: { id: rollId }, data: { generatedAt: new Date(), generatedById: actorId } });
  }

  private audit(tx: Prisma.TransactionClient, userId: number, action: string, studentId: number, details: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { userId, action, entity: 'student', entityId: String(studentId), details } });
  }
}
