import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { assignBundleRefs, bundleRefPrefix, type DummyData, type DummyPaper, type DummySaveInput, type DummyScreen, type DummySetup, type DummyStudents } from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));

/**
 * Dummy numbering: the confidential number each student's answer script carries for a paper. Numbers are worked out on the
 * screen and stored here; every save and clear is audited, but the numbers themselves are not copied into the audit log.
 */
@Injectable()
export class DummyNumberingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly applications: ExamApplicationsService,
  ) {}

  async screen(cycleId?: number): Promise<DummyScreen> {
    const cycles = await this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] });
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const [data, perCover, auto] = await Promise.all([
      this.data(chosen?.id ?? null),
      this.settings.get('exam.scriptsPerCover'),
      this.settings.get('exam.dummyAutoShuffle'),
    ]);
    return { ...data, cycles: cycles.map(toCycleOption), scriptsPerCover: typeof perCover === 'number' ? perCover : null, autoShuffle: auto === true };
  }

  /** Every paper on the cycle's timetable with its registered students and how much of it is numbered. */
  async data(cycleId: number | null): Promise<DummyData> {
    if (cycleId === null) return { cycleId, papers: [] };
    const [entries, counts, numbered, absentRows, refs] = await Promise.all([
      this.prisma.examTimetableEntry.findMany({
        where: { cycleId, NOT: { qpCode: '' } },
        include: { subject: { select: { code: true, name: true, branchId: true } } },
        orderBy: [{ examDate: 'asc' }, { session: 'asc' }, { qpCode: 'asc' }, { subject: { code: 'asc' } }],
      }),
      this.prisma.$queryRaw<{ qpCode: string; n: number }[]>(Prisma.sql`
        SELECT te."qpCode" AS "qpCode", COUNT(DISTINCT rs."studentId")::int AS n
        FROM exam_timetable_entries te
        JOIN nominal_roll_subjects ns ON ns."subjectId" = te."subjectId"
        JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
        JOIN nominal_rolls r ON r.id = rs."rollId" AND r."cycleId" = te."cycleId"
        WHERE te."cycleId" = ${cycleId} AND te."qpCode" <> ''
        GROUP BY te."qpCode"`),
      this.prisma.dummyNumber.groupBy({ by: ['qpCode', 'bundleRefNo'], where: { cycleId }, _count: { _all: true }, _min: { dummyNo: true }, _max: { dummyNo: true } }),
      this.prisma.examAttendance.groupBy({ by: ['qpCode'], where: { cycleId, present: false }, _count: { _all: true } }),
      this.bundleRefs(this.prisma, cycleId),
    ]);
    const absentOf = new Map(absentRows.map((a) => [a.qpCode, a._count._all]));
    const registered = new Map(counts.map((c) => [c.qpCode, c.n]));
    const stored = new Map(numbered.map((n) => [n.qpCode, n]));

    // The programme of a paper reads like B.TECH-AIDS: the category's short name, then the branch's. Subjects that share a paper may be of several.
    const branches = await this.prisma.programme.findMany({
      where: { id: { in: [...new Set(entries.map((e) => e.subject.branchId))] } },
      select: { id: true, name: true, shortName: true, parent: { select: { name: true, shortName: true } } },
    });
    const programmeOf = new Map(branches.map((b) => [b.id, `${b.parent?.shortName || b.parent?.name || ''}-${b.shortName || b.name}`.replace(/^-/, '')]));
    const programmesOf = new Map<string, Set<string>>();
    for (const e of entries) {
      const set = programmesOf.get(e.qpCode) ?? new Set<string>();
      set.add(programmeOf.get(e.subject.branchId) ?? '');
      programmesOf.set(e.qpCode, set);
    }

    const papers = new Map<string, DummyPaper>();
    for (const e of entries) {
      const found = papers.get(e.qpCode);
      if (found) {
        found.alsoFor.push(e.subject.code);
        continue;
      }
      const n = stored.get(e.qpCode);
      const reg = registered.get(e.qpCode) ?? 0;
      papers.set(e.qpCode, {
        qpCode: e.qpCode, subjectCode: e.subject.code, subjectName: e.subject.name, alsoFor: [], examDate: isoDate(e.examDate), session: e.session,
        registered: reg, absent: absentOf.get(e.qpCode) ?? 0, appeared: reg - (absentOf.get(e.qpCode) ?? 0), numbered: n?._count._all ?? 0, fromNo: n?._min.dummyNo ?? null, toNo: n?._max.dummyNo ?? null, bundleRefNo: refs.get(e.qpCode) ?? '', programmes: [...(programmesOf.get(e.qpCode) ?? [])].filter(Boolean).join(', '),
      });
    }
    return { cycleId, papers: [...papers.values()] };
  }

  /** The students registered for the paper, in register number order, with their saved dummy numbers. */
  async students(cycleId: number, qpCode: string): Promise<DummyStudents> {
    const subjectIds = await this.paperSubjects(cycleId, qpCode);
    const [rows, numbers, absentees] = await Promise.all([
      this.prisma.nominalRollStudent.findMany({
        where: { roll: { cycleId }, subjects: { some: { subjectId: { in: subjectIds } } } },
        select: { studentId: true, student: { select: { name: true, registerNo: true, admissionNo: true } } },
      }),
      this.prisma.dummyNumber.findMany({ where: { cycleId, qpCode } }),
      this.prisma.examAttendance.findMany({ where: { cycleId, qpCode, present: false }, select: { studentId: true } }),
    ]);
    const absent = new Set(absentees.map((a) => a.studentId));
    const byStudent = new Map(numbers.map((n) => [n.studentId, n.dummyNo]));
    const seen = new Set<number>();
    const students = rows
      .filter((r) => !absent.has(r.studentId) && !seen.has(r.studentId) && seen.add(r.studentId))
      .map((r) => ({ studentId: r.studentId, registerNo: r.student.registerNo ?? r.student.admissionNo, name: r.student.name, dummyNo: byStudent.get(r.studentId) ?? null }))
      .sort((a, b) => a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }));
    return { qpCode, bundleRefNo: (await this.bundleRefs(this.prisma, cycleId)).get(qpCode) ?? '', students };
  }

  /**
   * The B.R.No. of every paper of the cycle: BR, the year, OS / ES / SP and a number from 001 that follows the exam order
   * (date, session, Q.P. code), so one day's papers are numbered one after another and the next day carries on. A paper that
   * is already numbered keeps the B.R.No. it was saved with.
   */
  private async bundleRefs(db: Pick<PrismaService, 'examCycle' | 'examTimetableEntry' | 'dummyNumber'>, cycleId: number): Promise<Map<string, string>> {
    const cycle = await db.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const [entries, saved] = await Promise.all([
      db.examTimetableEntry.findMany({ where: { cycleId, NOT: { qpCode: '' } }, select: { qpCode: true }, orderBy: [{ examDate: 'asc' }, { session: 'asc' }, { qpCode: 'asc' }] }),
      db.dummyNumber.findMany({ where: { cycleId, NOT: { bundleRefNo: '' } }, distinct: ['qpCode'], select: { qpCode: true, bundleRefNo: true } }),
    ]);
    const savedOf = new Map(saved.map((s) => [s.qpCode, s.bundleRefNo]));
    const codes = [...new Set(entries.map((e) => e.qpCode))];
    return assignBundleRefs(bundleRefPrefix(cycle), codes.map((qpCode) => ({ qpCode, saved: savedOf.get(qpCode) ?? '' })));
  }

  /** Replaces the paper's numbering with the given one. */
  async save(input: DummySaveInput, actorId: number): Promise<DummyData> {
    const registered = new Set((await this.students(input.cycleId, input.qpCode)).students.map((s) => s.studentId));
    if (registered.size === 0) throw new NotFoundException('That question paper has no registered students. Reload the screen.');
    if (input.assignments.some((a) => !registered.has(a.studentId))) throw new BadRequestException('A student is not registered for this paper. Reload the screen.');
    // A dummy number is used once in a cycle: refuse any number another paper already holds, and say which paper.
    const taken = await this.prisma.dummyNumber.findMany({
      where: { cycleId: input.cycleId, qpCode: { not: input.qpCode }, dummyNo: { in: input.assignments.map((a) => a.dummyNo) } },
      select: { qpCode: true, dummyNo: true },
      orderBy: { dummyNo: 'asc' },
    });
    if (taken.length > 0) {
      const papers = [...new Set(taken.map((t) => t.qpCode))].join(', ');
      throw new ConflictException(
        `${taken.length} of these numbers (from ${taken[0]?.dummyNo}) are already given to ${papers} in this cycle. Choose a starting number that is not used.`,
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        // One save at a time per cycle, so two papers never get the same B.R.No.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${input.cycleId}::int)`;
        // The paper's B.R.No. is stored with its numbers: the one it has, or the one its place in the exam order gives.
        const bundleRefNo = (await this.bundleRefs(tx, input.cycleId)).get(input.qpCode) ?? '';
        await tx.dummyNumber.deleteMany({ where: { cycleId: input.cycleId, qpCode: input.qpCode } });
        await tx.dummyNumber.createMany({
          data: input.assignments.map((a) => ({ cycleId: input.cycleId, qpCode: input.qpCode, studentId: a.studentId, dummyNo: a.dummyNo, bundleRefNo, createdById: actorId })),
        });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'DUMMY_NUMBERS_SAVED', entity: 'exam_cycle', entityId: String(input.cycleId), details: { qpCode: input.qpCode, students: input.assignments.length } },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('Some of these numbers are already used by another paper in this cycle. Choose a different starting number.');
      }
      throw error;
    }
    return this.data(input.cycleId);
  }

  async clear(cycleId: number, qpCode: string, actorId: number): Promise<DummyData> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.dummyNumber.deleteMany({ where: { cycleId, qpCode } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DUMMY_NUMBERS_CLEARED', entity: 'exam_cycle', entityId: String(cycleId), details: { qpCode, students: count } } });
    });
    return this.data(cycleId);
  }

  async setup(cycleId: number): Promise<DummySetup> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return { institution: await this.applications.institution(), examName: cycle.name };
  }

  async export(cycleId: number, qpCode: string, actorId: number): Promise<Buffer> {
    const { students, bundleRefNo } = await this.students(cycleId, qpCode);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Dummy numbers');
    sheet.addRow([`Dummy numbers of ${qpCode}${bundleRefNo ? ` (B.R.No. ${bundleRefNo})` : ''}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['S.No', 'Register No.', 'Student name', 'Dummy No.']).font = { bold: true };
    students.forEach((s, i) => sheet.addRow([i + 1, s.registerNo, s.name, s.dummyNo]));
    [6, 18, 32, 12].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    await this.prisma.auditLog.create({ data: { userId: actorId, action: 'DUMMY_NUMBERS_EXPORTED', entity: 'exam_cycle', entityId: String(cycleId), details: { qpCode } } });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** The subjects of the cycle that share the paper code. */
  private async paperSubjects(cycleId: number, qpCode: string): Promise<number[]> {
    const rows = await this.prisma.examTimetableEntry.findMany({ where: { cycleId, qpCode }, select: { subjectId: true } });
    return rows.map((r) => r.subjectId);
  }
}
