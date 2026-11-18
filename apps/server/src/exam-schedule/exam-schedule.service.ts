import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  paperMismatches,
  studentSemester,
  type ExamSession,
  type ScheduleClash,
  type ScheduleData,
  type ScheduleRow,
  type ScheduleSaveInput,
  type ScheduleScreen,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

interface Registration {
  subjectId: number;
  kind: 'REGULAR' | 'ARREAR' | 'IMPROVEMENT';
  batchYear: number;
  n: number;
}

/**
 * Question paper codes, exam dates and sessions for the subjects of an exam cycle. The Question Paper Code Assignment
 * and Exam Timetable screens both read and write the same entries.
 */
@Injectable()
export class ExamScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: the exam cycles and branches plus every subject of the starting cycle, in one response. */
  async screen(cycleId?: number): Promise<ScheduleScreen> {
    const [cycles, branches] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(chosen?.id ?? null);
    return { ...data, cycles: cycles.map(toCycleOption), branches };
  }

  /**
   * Every subject offered in the cycle's year or registered for in the cycle, with its registration counts and its
   * question paper code, date and session. Filtering by branch, batch and so on is done on the screen, so changing a filter needs no call.
   */
  async data(cycleId: number | null): Promise<ScheduleData> {
    const empty: ScheduleData = { cycleId, rows: [], holidays: [], clashes: [], clashTotal: 0 };
    if (cycleId === null) return empty;
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) return empty;

    const registrations = await this.prisma.$queryRaw<Registration[]>(Prisma.sql`
      SELECT ns."subjectId" AS "subjectId", ns.kind::text AS kind, r."batchYear" AS "batchYear", COUNT(*)::int AS n
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}
      GROUP BY ns."subjectId", ns.kind, r."batchYear"`);
    const registeredIds = [...new Set(registrations.map((r) => r.subjectId))];

    const [subjects, entries, holidays, students] = await Promise.all([
      this.prisma.subject.findMany({
        where: { OR: [{ id: { in: registeredIds } }, { academicYear: cycle.year }] },
        include: { branch: { select: { name: true } } },
        orderBy: [{ branchId: 'asc' }, { semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.examTimetableEntry.findMany({ where: { cycleId } }),
      this.prisma.holiday.findMany({
        where: { date: { gte: toDate(`${cycle.year}-01-01`), lte: toDate(`${cycle.year + 1}-12-31`) } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.student.findMany({ where: { status: 'ALIVE' }, select: { branchId: true, academicYear: true, semesterAdmitted: true } }),
    ]);
    // Students per branch and semester for this cycle: the total a subject's registered count is out of.
    const inSemester = new Map<string, number>();
    for (const st of students) {
      const key = `${st.branchId}:${studentSemester(cycle, st.academicYear, st.semesterAdmitted)}`;
      inSemester.set(key, (inSemester.get(key) ?? 0) + 1);
    }
    const entryBySubject = new Map(entries.map((e) => [e.subjectId, e]));

    // An odd-semester cycle examines odd semesters only (and the reverse). Anything registered for in the cycle is kept regardless.
    const inCycle = subjects.filter((s) => registeredIds.includes(s.id) || (s.semesterNo % 2 === 1) === (cycle.semester === 'ODD'));

    const rows: ScheduleRow[] = inCycle.map((s) => {
      const mine = registrations.filter((r) => r.subjectId === s.id);
      const entry = entryBySubject.get(s.id);
      return {
        subjectId: s.id,
        code: s.code,
        name: s.name,
        semesterNo: s.semesterNo,
        subjectYear: s.academicYear,
        branchId: s.branchId,
        branch: s.branch.name,
        regular: mine.filter((r) => r.kind === 'REGULAR').reduce((n, r) => n + r.n, 0),
        arrear: mine.filter((r) => r.kind !== 'REGULAR').reduce((n, r) => n + r.n, 0),
        eligible: inSemester.get(`${s.branchId}:${s.semesterNo}`) ?? 0,
        batches: [...new Set(mine.map((r) => r.batchYear))].sort((a, b) => a - b),
        qpCode: entry?.qpCode ?? '',
        examDate: isoDate(entry?.examDate ?? null),
        session: entry?.session ?? null,
      };
    });

    const { clashes, clashTotal } = await this.clashes(cycleId);
    return {
      cycleId,
      rows,
      holidays: holidays.map((h) => ({ date: isoDate(h.date), nature: h.nature, isFullDay: h.isFullDay })),
      clashes,
      clashTotal,
    };
  }

  /**
   * Saves question paper codes (and, from the timetable, dates and sessions) for the subjects given. A subject left with no
   * code, date or session has its entry removed. Subjects that share a code must end up with the same date and session.
   */
  async save(input: ScheduleSaveInput, scope: 'codes' | 'all', actorId: number): Promise<ScheduleData> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const ids = input.entries.map((e) => e.subjectId);
    const subjects = await this.prisma.subject.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (subjects.length !== new Set(ids).size) throw new BadRequestException('A subject no longer exists. Reload the screen.');

    // What each subject will hold after this save: the new values, or the stored ones for what was not changed here.
    const stored = await this.prisma.examTimetableEntry.findMany({ where: { cycleId: cycle.id }, include: { subject: { select: { code: true } } } });
    const next = new Map<number, { qpCode: string; examDate: string; session: ExamSession | null; code: string }>();
    for (const e of stored) next.set(e.subjectId, { qpCode: e.qpCode, examDate: isoDate(e.examDate), session: e.session, code: e.subject.code });
    const codes = new Map((await this.prisma.subject.findMany({ where: { id: { in: ids } }, select: { id: true, code: true } })).map((s) => [s.id, s.code]));
    for (const e of input.entries) {
      const before = next.get(e.subjectId);
      next.set(e.subjectId, {
        code: codes.get(e.subjectId) ?? '',
        qpCode: e.qpCode,
        examDate: scope === 'all' ? e.examDate : (before?.examDate ?? ''),
        session: scope === 'all' ? e.session : (before?.session ?? null),
      });
    }
    const mismatches = paperMismatches([...next.values()]);
    if (mismatches.length > 0) {
      const m = mismatches[0]!;
      throw new BadRequestException(
        `Subjects with the same question paper code are one paper, so they need the same date and session. Check ${m.qpCode}: ${m.subjects.join(', ')}.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const e of input.entries) {
        const value = next.get(e.subjectId)!;
        if (value.qpCode === '' && value.examDate === '' && value.session === null) {
          await tx.examTimetableEntry.deleteMany({ where: { cycleId: cycle.id, subjectId: e.subjectId } });
          continue;
        }
        const data = { qpCode: value.qpCode, examDate: value.examDate === '' ? null : toDate(value.examDate), session: value.session };
        await tx.examTimetableEntry.upsert({
          where: { cycleId_subjectId: { cycleId: cycle.id, subjectId: e.subjectId } },
          create: { cycleId: cycle.id, subjectId: e.subjectId, ...data },
          update: data,
        });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: scope === 'all' ? 'EXAM_TIMETABLE_SAVED' : 'QP_CODES_SAVED',
          entity: 'exam_cycle',
          entityId: String(cycle.id),
          details: { subjects: input.entries.length },
        },
      });
    });
    return this.data(cycle.id);
  }

  /** Students with two different papers in the same date and session. Subjects sharing a question paper code are one paper. */
  private async clashes(cycleId: number): Promise<{ clashes: ScheduleClash[]; clashTotal: number }> {
    const found = await this.prisma.$queryRaw<{ studentId: number; date: string; session: ExamSession; codes: string[] }[]>(Prisma.sql`
      SELECT rs."studentId" AS "studentId", e."examDate"::text AS date, e.session::text AS session, array_agg(DISTINCT s.code) AS codes
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      JOIN exam_timetable_entries e ON e."subjectId" = ns."subjectId" AND e."cycleId" = r."cycleId"
      JOIN subjects s ON s.id = ns."subjectId"
      WHERE r."cycleId" = ${cycleId} AND e."examDate" IS NOT NULL AND e.session IS NOT NULL
      GROUP BY rs."studentId", e."examDate", e.session
      HAVING COUNT(DISTINCT CASE WHEN e."qpCode" <> '' THEN lower(e."qpCode") ELSE s.id::text END) > 1
      ORDER BY e."examDate", rs."studentId"`);
    const shown = found.slice(0, 100);
    const students = shown.length
      ? await this.prisma.student.findMany({ where: { id: { in: shown.map((c) => c.studentId) } }, select: { id: true, name: true, registerNo: true, admissionNo: true } })
      : [];
    const byId = new Map(students.map((s) => [s.id, s]));
    return {
      clashTotal: found.length,
      clashes: shown.map((c) => ({
        studentId: c.studentId,
        name: byId.get(c.studentId)?.name ?? '',
        registerNo: byId.get(c.studentId)?.registerNo ?? byId.get(c.studentId)?.admissionNo ?? '',
        date: c.date,
        session: c.session,
        subjects: c.codes,
      })),
    };
  }
}
