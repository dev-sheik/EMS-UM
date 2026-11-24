import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  computeClaims,
  dutyAbstract,
  type DutyAllotment,
  type DutyAllotmentInput,
  type DutyBulkInput,
  type DutyData,
  type DutyHallHint,
  type DutyRate,
  type DutyScreen,
  type DutySetup,
} from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { SeatingLookupService } from '../seating-plans/seating-lookup.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const SESSION = { FORENOON: 'FN', AFTERNOON: 'AN' } as const;

const include = {
  rate: { select: { label: true, unit: true } },
  staff: { select: { name: true, category: true, institution: true } },
  hall: { select: { name: true } },
  subject: { select: { code: true } },
} satisfies Prisma.DutyAllotmentInclude;
type Row = Prisma.DutyAllotmentGetPayload<{ include: typeof include }>;

const toAllotment = (r: Row): DutyAllotment => ({
  id: r.id,
  cycleId: r.cycleId,
  rateId: r.rateId,
  staffId: r.staffId,
  examDate: isoDate(r.examDate),
  session: r.session,
  hallId: r.hallId,
  subjectId: r.subjectId,
  quantity: r.quantity,
  dutyLabel: r.rate.label,
  staffName: r.staff.name,
  staffCategory: r.staff.category,
  institution: r.staff.institution,
  hallName: r.hall?.name ?? '',
  subjectCode: r.subject?.code ?? '',
});

/** Exam duty allotments: who is on which duty at which date and session, and what they can claim for it. */
@Injectable()
export class DutyAllotmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applications: ExamApplicationsService,
    private readonly seating: SeatingLookupService,
  ) {}

  async screen(cycleId?: number): Promise<DutyScreen> {
    const [cycles, rates, staff, halls, subjects] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.rates(),
      this.prisma.staff.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, designation: true, category: true, institution: true }, orderBy: { name: 'asc' } }),
      this.prisma.examHall.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.subject.findMany({ where: { timetableEntries: { some: {} } }, select: { id: true, code: true, name: true }, orderBy: { code: 'asc' }, distinct: ['code'] }),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(chosen?.id ?? null);
    return { ...data, cycles: cycles.map(toCycleOption), rates, staff, halls, subjects };
  }

  async data(cycleId: number | null): Promise<DutyData> {
    if (cycleId === null) return { cycleId, allotments: [] };
    const rows = await this.prisma.dutyAllotment.findMany({ where: { cycleId }, include, orderBy: [{ examDate: 'asc' }, { session: 'asc' }, { id: 'asc' }] });
    return { cycleId, allotments: rows.map(toAllotment) };
  }

  /** The halls with a seating plan on a date and session, with how many students sit in each and how many duties are already given for it. */
  async hallHints(cycleId: number, date: string, session: 'FORENOON' | 'AFTERNOON'): Promise<DutyHallHint[]> {
    const day = toDate(date);
    const [seated, duties, halls] = await Promise.all([
      this.seating.seatedByHall(cycleId, day, session),
      this.prisma.dutyAllotment.groupBy({ by: ['hallId'], where: { cycleId, examDate: day, session, NOT: { hallId: null } }, _count: { _all: true } }),
      this.prisma.examHall.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    const dutyOf = new Map(duties.map((d) => [d.hallId, d._count._all]));
    return halls
      .filter((h) => seated.has(h.id))
      .map((h) => ({ hallId: h.id, name: h.name, seated: seated.get(h.id) ?? 0, duties: dutyOf.get(h.id) ?? 0 }));
  }

  async create(input: DutyAllotmentInput, actorId: number): Promise<DutyData> {
    await this.checked(input);
    try {
      const created = await this.prisma.dutyAllotment.create({ data: { ...this.fields(input), createdById: actorId } });
      await this.audit(actorId, 'DUTY_ALLOTTED', created.id, { staffId: input.staffId, rateId: input.rateId, date: input.examDate });
    } catch (error) {
      this.translate(error);
    }
    return this.data(input.cycleId);
  }

  /** The same duty for each working day in the range; Sundays and full-day holidays are left out. */
  async bulk(input: DutyBulkInput, actorId: number): Promise<DutyData & { added: number; skipped: number }> {
    await this.checked({ ...input, examDate: input.fromDate });
    const holidays = new Set(
      (await this.prisma.holiday.findMany({ where: { date: { gte: toDate(input.fromDate), lte: toDate(input.toDate) }, isFullDay: true } })).map((h) => isoDate(h.date)),
    );
    const days: string[] = [];
    const last = toDate(input.toDate);
    for (let d = toDate(input.fromDate); d <= last && days.length < 400; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = isoDate(d);
      if (d.getUTCDay() !== 0 && !holidays.has(iso)) days.push(iso);
    }
    if (days.length === 0) throw new BadRequestException('Every day in that range is a Sunday or a holiday.');
    const taken = await this.prisma.dutyAllotment.findMany({
      where: { cycleId: input.cycleId, staffId: input.staffId, session: input.session, examDate: { in: days.map(toDate) } },
      select: { examDate: true },
    });
    const busy = new Set(taken.map((t) => isoDate(t.examDate)));
    const free = days.filter((d) => !busy.has(d));
    if (free.length === 0) throw new ConflictException('This person already has a duty in that session on every one of those days.');
    await this.prisma.$transaction(async (tx) => {
      await tx.dutyAllotment.createMany({
        data: free.map((day) => ({ ...this.fields({ ...input, examDate: day }), createdById: actorId })),
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'DUTY_ALLOTTED_RANGE', entity: 'exam_cycle', entityId: String(input.cycleId), details: { staffId: input.staffId, rateId: input.rateId, days: free.length } },
      });
    });
    return { ...(await this.data(input.cycleId)), added: free.length, skipped: days.length - free.length };
  }

  async update(id: number, input: DutyAllotmentInput, actorId: number): Promise<DutyData> {
    const existing = await this.prisma.dutyAllotment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This duty no longer exists. Reload the screen.');
    if (existing.cycleId !== input.cycleId) throw new BadRequestException('A duty cannot be moved to another exam cycle.');
    await this.checked(input);
    try {
      await this.prisma.dutyAllotment.update({ where: { id }, data: this.fields(input) });
      await this.audit(actorId, 'DUTY_UPDATED', id, { staffId: input.staffId, rateId: input.rateId, date: input.examDate });
    } catch (error) {
      this.translate(error);
    }
    return this.data(input.cycleId);
  }

  async remove(id: number, actorId: number): Promise<DutyData> {
    const existing = await this.prisma.dutyAllotment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This duty no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.dutyAllotment.delete({ where: { id } });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'DUTY_DELETED', entity: 'duty_allotment', entityId: String(id), details: { staffId: existing.staffId, rateId: existing.rateId } },
      });
    });
    return this.data(existing.cycleId);
  }

  async setup(cycleId: number): Promise<DutySetup> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return { institution: await this.applications.institution(), examName: cycle.name };
  }

  /** Allotments, claims and abstract for the cycle in one workbook. */
  async export(cycleId: number): Promise<Buffer> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const [{ allotments }, rates] = await Promise.all([this.data(cycleId), this.rates()]);
    const workbook = new ExcelJS.Workbook();
    const bold = (row: ExcelJS.Row) => (row.font = { bold: true });

    const list = workbook.addWorksheet('Duties');
    list.addRow([`Exam duty allotments: ${cycle.name}`]).font = { bold: true, size: 13 };
    list.addRow([]);
    bold(list.addRow(['S.No', 'Date', 'Session', 'Duty', 'Hall', 'Name of the staff', 'Institution', 'Sub. code', 'Quantity']));
    allotments.forEach((a, i) => list.addRow([i + 1, a.examDate, SESSION[a.session], a.dutyLabel, a.hallName, a.staffName, a.institution, a.subjectCode, a.quantity]));
    [6, 12, 9, 30, 20, 26, 26, 12, 10].forEach((w, i) => (list.getColumn(i + 1).width = w));

    const claim = computeClaims(allotments, rates);
    const claims = workbook.addWorksheet('Claims');
    bold(claims.addRow(['Name of the staff', 'Institution', 'Date', 'Session', 'Duty', 'Hall', 'Sub. code', 'Quantity', 'Claim', 'D.A.', 'Total']));
    for (const person of claim.claims) {
      for (const l of person.lines) {
        claims.addRow([person.name, person.institution, l.date, l.sessions.map((s) => SESSION[s]).join('+'), l.duty, l.hall, l.subjectCode, l.quantity, l.claim, l.allowance, l.claim + l.allowance]);
      }
      bold(claims.addRow([`${person.name}: total`, '', '', '', '', '', '', '', person.claimTotal, person.allowanceTotal, person.total]));
    }
    bold(claims.addRow(['All staff', '', '', '', '', '', '', '', '', '', claim.grandTotal]));
    [26, 26, 12, 9, 30, 20, 12, 10, 12, 12, 12].forEach((w, i) => (claims.getColumn(i + 1).width = w));

    const abstract = dutyAbstract(allotments);
    const sheet = workbook.addWorksheet('Abstract');
    bold(sheet.addRow(['Date', 'Session', ...abstract.duties, 'Total']));
    for (const r of abstract.rows) sheet.addRow([r.date, SESSION[r.session], ...abstract.duties.map((d) => r.counts[d] ?? 0), r.total]);
    bold(sheet.addRow(['Total', '', ...abstract.duties.map((d) => abstract.totals[d] ?? 0), abstract.total]));
    sheet.getColumn(1).width = 12;

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** Duty types (not the fixed allowance rates) with the rates claims are worked out from. */
  private async rates(): Promise<DutyRate[]> {
    const rows = await this.prisma.remunerationRate.findMany({ where: { NOT: { unit: 'FIXED' } }, orderBy: { sortOrder: 'asc' } });
    return rows.map((r) => ({
      id: r.id, dutyKey: r.dutyKey, label: r.label, unit: r.unit, claimHalfDay: num(r.claimHalfDay), claimFullDay: num(r.claimFullDay),
      claimPerUnit: num(r.claimPerUnit), daHalfDay: num(r.daHalfDay), daFullDay: num(r.daFullDay),
    }));
  }

  /** The cycle, duty, person, hall and subject exist, and a per-unit duty has a quantity. */
  private async checked(input: DutyAllotmentInput): Promise<void> {
    const [cycle, rate, staff, hall, subject] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: input.cycleId } }),
      this.prisma.remunerationRate.findUnique({ where: { id: input.rateId } }),
      this.prisma.staff.findUnique({ where: { id: input.staffId }, select: { id: true } }),
      input.hallId === null ? null : this.prisma.examHall.findUnique({ where: { id: input.hallId }, select: { id: true } }),
      input.subjectId === null ? null : this.prisma.subject.findUnique({ where: { id: input.subjectId }, select: { id: true } }),
    ]);
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    if (!rate || rate.unit === 'FIXED') throw new BadRequestException('Choose the duty from the list.');
    if (!staff) throw new BadRequestException('Choose the staff member from the list.');
    if (input.hallId !== null && !hall) throw new BadRequestException('Choose the hall from the list.');
    if (input.subjectId !== null && !subject) throw new BadRequestException('Choose the subject from the list.');
    if (rate.unit !== 'DAY' && input.quantity === null) throw new BadRequestException(`${rate.label} is paid per unit, so enter the quantity.`);
  }

  private fields(input: DutyAllotmentInput) {
    return {
      cycleId: input.cycleId, rateId: input.rateId, staffId: input.staffId, examDate: toDate(input.examDate), session: input.session,
      hallId: input.hallId, subjectId: input.subjectId, quantity: input.quantity,
    };
  }

  private translate(error: unknown): never {
    if ((error as { code?: string }).code === 'P2002') throw new ConflictException('This person already has a duty in that date and session.');
    throw error;
  }

  private audit(userId: number, action: string, id: number, details: Prisma.InputJsonValue) {
    return this.prisma.auditLog.create({ data: { userId, action, entity: 'duty_allotment', entityId: String(id), details } });
  }
}
