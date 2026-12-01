import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ExamSession,
  SavedSeatingPlan,
  SeatAllotment,
  SeatHall,
  SeatPaper,
  SeatStudent,
  SeatingDate,
  SeatingQuery,
  SeatingSaveInput,
  SeatingScreen,
  SeatingSource,
  SeatPosition,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { InternalTestsService } from '../internal-tests/internal-tests.service.js';
import { internalTestStudents } from '../internal-tests/test-students.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

/** Seating plans: where each student sits for an exam session. The layout itself is worked out on the screen and stored when saved. */
@Injectable()
export class SeatingPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tests: InternalTestsService,
  ) {}

  /** First view: cycles, tests and halls, plus the dated sessions of the starting cycle's end semester exams. */
  async screen(cycleId?: number): Promise<SeatingScreen> {
    const [cycles, setup, halls] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.tests.screen(),
      this.prisma.examHall.findMany({ orderBy: { name: 'asc' } }),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    return {
      cycles: cycles.map(toCycleOption),
      tests: setup.tests,
      halls: halls.map((h) => this.toHall(h)),
      cycleId: chosen?.id ?? null,
      dates: chosen ? await this.dates(chosen.id, 'END_SEMESTER', null) : [],
    };
  }

  /** The dates and sessions that have a timetable, for end semester exams or for internal tests. */
  async dates(cycleId: number, kind: 'END_SEMESTER' | 'INTERNAL_TEST', testId: number | null): Promise<SeatingDate[]> {
    const rows =
      kind === 'END_SEMESTER'
        ? await this.prisma.examTimetableEntry.findMany({ where: { cycleId, NOT: [{ examDate: null }, { session: null }] }, select: { examDate: true, session: true }, distinct: ['examDate', 'session'] })
        : await this.prisma.examInternalTimetableEntry.findMany({
            where: { cycleId, ...(testId === null ? {} : { testId }), NOT: [{ examDate: null }, { session: null }] },
            select: { examDate: true, session: true },
            distinct: ['examDate', 'session'],
          });
    return rows
      .map((r) => ({ date: isoDate(r.examDate as Date), session: r.session as ExamSession }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.session.localeCompare(b.session));
  }

  /** The papers of the session, the students who write them, and the saved plan if there is one. One call. */
  async source(q: SeatingQuery): Promise<SeatingSource> {
    const date = toDate(q.date);
    const paperOf = new Map<number, { key: string; label: string; order: number }>();
    const papers = new Map<string, SeatPaper>();
    let order = 0;
    const add = (subjectId: number, key: string, label: string, code: string) => {
      paperOf.set(subjectId, { key, label, order: order++ });
      const found = papers.get(key);
      if (found) found.subjects.push(code);
      else papers.set(key, { paperKey: key, label, subjects: [code], count: 0 });
    };

    if (q.kind === 'END_SEMESTER') {
      const entries = await this.prisma.examTimetableEntry.findMany({
        where: { cycleId: q.cycleId, examDate: date, session: q.session },
        include: { subject: { select: { code: true } } },
        orderBy: [{ qpCode: 'asc' }, { subject: { code: 'asc' } }],
      });
      for (const e of entries) add(e.subjectId, e.qpCode !== '' ? e.qpCode : `S${e.subjectId}`, e.qpCode !== '' ? e.qpCode : e.subject.code, e.subject.code);
    } else {
      const entries = await this.prisma.examInternalTimetableEntry.findMany({
        where: { cycleId: q.cycleId, ...(q.testId === null ? {} : { testId: q.testId }), examDate: date, session: q.session },
        include: { subject: { select: { code: true } } },
        orderBy: { subject: { code: 'asc' } },
      });
      for (const e of entries) add(e.subjectId, `S${e.subjectId}`, e.subject.code, e.subject.code);
    }

    // End semester exams seat the students on the cycle's nominal roll; an internal test is written by every student of the
    // paper's branch and semester, with no roll needed.
    const subjectIds = [...paperOf.keys()];
    const registrations =
      q.kind === 'END_SEMESTER'
        ? (
            await this.prisma.nominalRollSubject.findMany({
              where: { subjectId: { in: subjectIds }, rollStudent: { roll: { cycleId: q.cycleId } } },
              select: {
                subjectId: true,
                rollStudent: { select: { student: { select: { id: true, name: true, registerNo: true, admissionNo: true, section: true, gender: true, branch: { select: { name: true } } } } } },
              },
            })
          ).map((r) => ({ subjectId: r.subjectId, student: r.rollStudent.student }))
        : await internalTestStudents(this.prisma, q.cycleId, subjectIds);
    // A student registered for two papers of the session is seated once, with the paper that comes first.
    const chosen = new Map<number, { subjectId: number; reg: (typeof registrations)[number] }>();
    let clashes = 0;
    for (const reg of registrations) {
      const id = reg.student.id;
      const have = chosen.get(id);
      if (!have) chosen.set(id, { subjectId: reg.subjectId, reg });
      else {
        clashes += have.subjectId === reg.subjectId ? 0 : 1;
        if ((paperOf.get(reg.subjectId)?.order ?? 0) < (paperOf.get(have.subjectId)?.order ?? 0)) chosen.set(id, { subjectId: reg.subjectId, reg });
      }
    }
    const students: SeatStudent[] = [...chosen.values()].map(({ subjectId, reg }) => {
      const s = reg.student;
      const paper = paperOf.get(subjectId)!;
      return {
        studentId: s.id, registerNo: s.registerNo ?? s.admissionNo, name: s.name, paperKey: paper.key,
        branch: s.branch.name, section: s.section, gender: s.gender ?? '',
      };
    });
    for (const s of students) {
      const p = papers.get(s.paperKey);
      if (p) p.count++;
    }

    return { papers: [...papers.values()], students, clashes, plan: await this.plan(q) };
  }

  /** Replaces the plan of the session. A locked plan has to be unlocked first. */
  async save(input: SeatingSaveInput, actorId: number): Promise<SavedSeatingPlan> {
    const key = this.key(input);
    const existing = await this.prisma.seatingPlan.findUnique({ where: { cycleId_kind_testKey_examDate_session: key } });
    if (existing?.lockedAt) throw new ConflictException('This plan is locked. Unlock it before saving changes.');

    const halls = await this.prisma.examHall.findMany({ where: { id: { in: input.hallIds } }, select: { id: true } });
    if (halls.length !== new Set(input.hallIds).size) throw new BadRequestException('A hall no longer exists. Reload the screen.');
    const students = await this.prisma.student.count({ where: { id: { in: input.allotments.map((a) => a.studentId) } } });
    if (students !== input.allotments.length) throw new BadRequestException('A student no longer exists. Reload the screen.');

    const data = {
      pattern: input.pattern, arrangement: input.arrangement, hallOrder: input.hallOrder, paperOrder: input.paperOrder as Prisma.InputJsonValue,
      testId: input.kind === 'INTERNAL_TEST' ? input.testId : null,
    };
    const plan = await this.prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.seatingPlan.update({ where: { id: existing.id }, data })
        : await tx.seatingPlan.create({ data: { ...key, examDate: key.examDate, ...data, createdById: actorId } });
      await tx.seatingAllotment.deleteMany({ where: { planId: saved.id } });
      await tx.seatingPlanHall.deleteMany({ where: { planId: saved.id } });
      await tx.seatingPlanHall.createMany({ data: input.hallIds.map((hallId, position) => ({ planId: saved.id, hallId, position })) });
      await tx.seatingAllotment.createMany({ data: input.allotments.map((a) => ({ planId: saved.id, ...a })) });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'SEATING_PLAN_SAVED', entity: 'seating_plan', entityId: String(saved.id), details: { kind: input.kind, date: input.date, session: input.session, students: input.allotments.length, halls: input.hallIds.length } },
      });
      return saved;
    });
    return (await this.plan({ cycleId: input.cycleId, kind: input.kind, testId: input.testId, date: input.date, session: input.session }, plan.id)) as SavedSeatingPlan;
  }

  async lock(planId: number, lock: boolean, actorId: number): Promise<SavedSeatingPlan> {
    const plan = await this.prisma.seatingPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException('This plan no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.seatingPlan.update({ where: { id: planId }, data: { lockedAt: lock ? new Date() : null, lockedById: lock ? actorId : null } });
      await tx.auditLog.create({ data: { userId: actorId, action: lock ? 'SEATING_PLAN_LOCKED' : 'SEATING_PLAN_UNLOCKED', entity: 'seating_plan', entityId: String(planId), details: {} } });
    });
    return (await this.plan(
      { cycleId: plan.cycleId, kind: plan.kind, testId: plan.testId, date: isoDate(plan.examDate), session: plan.session },
      planId,
    )) as SavedSeatingPlan;
  }

  async remove(planId: number, actorId: number): Promise<void> {
    const plan = await this.prisma.seatingPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException('This plan no longer exists. Reload the screen.');
    if (plan.lockedAt) throw new ConflictException('This plan is locked. Unlock it before deleting it.');
    await this.prisma.$transaction(async (tx) => {
      await tx.seatingPlan.delete({ where: { id: planId } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'SEATING_PLAN_DELETED', entity: 'seating_plan', entityId: String(planId), details: {} } });
    });
  }

  private key(q: { cycleId: number; kind: 'END_SEMESTER' | 'INTERNAL_TEST'; testId: number | null; date: string; session: ExamSession }) {
    return { cycleId: q.cycleId, kind: q.kind, testKey: q.kind === 'INTERNAL_TEST' ? (q.testId ?? 0) : 0, examDate: toDate(q.date), session: q.session };
  }

  private async plan(q: SeatingQuery, id?: number): Promise<SavedSeatingPlan | null> {
    const row = await this.prisma.seatingPlan.findFirst({
      where: id !== undefined ? { id } : (() => { const k = this.key(q); return { cycleId: k.cycleId, kind: k.kind, testKey: k.testKey, examDate: k.examDate, session: k.session }; })(),
      include: { halls: { orderBy: { position: 'asc' } }, allotments: { orderBy: [{ hallId: 'asc' }, { seatNo: 'asc' }] } },
    });
    if (!row) return null;
    const allotments: SeatAllotment[] = row.allotments.map((a) => ({ hallId: a.hallId, row: a.row, column: a.column, seatNo: a.seatNo, studentId: a.studentId, paperKey: a.paperKey }));
    return {
      id: row.id, pattern: row.pattern, arrangement: row.arrangement, hallOrder: row.hallOrder, paperOrder: Array.isArray(row.paperOrder) ? (row.paperOrder as string[]) : [],
      hallIds: row.halls.map((h) => h.hallId), allotments, lockedAt: row.lockedAt?.toISOString() ?? null,
    };
  }

  private toHall(h: { id: number; name: string; rowCount: number; columnCount: number; numberingOrder: 'VERTICAL' | 'HORIZONTAL'; direction: 'STRAIGHT' | 'CURVED'; occupants: number; damagedSeats: unknown }): SeatHall {
    return {
      id: h.id, name: h.name, rowCount: h.rowCount, columnCount: h.columnCount, numberingOrder: h.numberingOrder, direction: h.direction, occupants: h.occupants,
      damagedSeats: Array.isArray(h.damagedSeats) ? (h.damagedSeats as SeatPosition[]) : [],
    };
  }
}
