import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  nextRefNo,
  type QpHistory,
  type QpHistoryRow,
  type QpOffer,
  type QpOfferInput,
  type QpOrder,
  type QpPaper,
  type QpSettingData,
  type QpSettingScreen,
  type QpUsage,
} from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const toDate = (value: string) => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));

const offerInclude = {
  setter: { select: { name: true, designation: true } },
  reusedFrom: { select: { setName: true, cycle: { select: { name: true } } } },
} satisfies Prisma.QpSettingOfferInclude;
type OfferRow = Prisma.QpSettingOfferGetPayload<{ include: typeof offerInclude }>;

const toOffer = (o: OfferRow): QpOffer => ({
  id: o.id,
  cycleId: o.cycleId,
  qpCode: o.qpCode,
  subjectId: o.subjectId,
  setName: o.setName,
  setterId: o.setterId,
  setterName: o.setter.name,
  setterDesignation: o.setter.designation,
  refNo: o.refNo,
  letterDate: isoDate(o.letterDate),
  expectedDate: isoDate(o.expectedDate),
  maxMarks: o.maxMarks,
  setCount: o.setCount,
  schemeCount: o.schemeCount,
  translation: o.translation,
  receivedDate: isoDate(o.receivedDate),
  usage: o.usage,
  remarks: o.remarks,
  reusedFromId: o.reusedFromId,
  reusedFromLabel: o.reusedFrom ? `${o.reusedFrom.cycle.name} – set ${o.reusedFrom.setName}` : '',
});

const asText = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() !== '' ? v : fallback);
const asNumber = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Question paper setting: who is asked to set each paper of a cycle's timetable, and what they sent back. */
@Injectable()
export class QpSettingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
    private readonly applications: ExamApplicationsService,
  ) {}

  /** First view: cycles, branches and setters plus the papers and requests of the starting cycle, in one response. */
  async screen(cycleId?: number): Promise<QpSettingScreen> {
    const [cycles, branches, staff] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      this.prisma.staff.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true, name: true, designation: true, institution: true, qpSettingUg: true, qpSettingPg: true, department: { select: { name: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(chosen?.id ?? null);
    return {
      ...data,
      cycles: cycles.map(toCycleOption),
      branches,
      setters: staff.map((s) => ({
        id: s.id, name: s.name, designation: s.designation, department: s.department?.name ?? '', institution: s.institution,
        qpSettingUg: s.qpSettingUg, qpSettingPg: s.qpSettingPg,
      })),
    };
  }

  /** The papers of the cycle's timetable (those with a question paper code) and every request made for them. */
  async data(cycleId: number | null): Promise<QpSettingData> {
    const empty: QpSettingData = { cycleId, papers: [], offers: [], nextRefNo: '' };
    if (cycleId === null) return empty;
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) return empty;

    const [entries, offers, refs] = await Promise.all([
      this.prisma.examTimetableEntry.findMany({
        where: { cycleId, NOT: { qpCode: '' } },
        include: { subject: { include: { branch: { select: { name: true } } } } },
        orderBy: [{ subject: { branchId: 'asc' } }, { subject: { semesterNo: 'asc' } }, { subject: { serialNo: 'asc' } }, { subject: { code: 'asc' } }],
      }),
      this.prisma.qpSettingOffer.findMany({ where: { cycleId }, include: offerInclude, orderBy: [{ qpCode: 'asc' }, { setName: 'asc' }] }),
      this.prisma.qpSettingOffer.findMany({ where: { cycleId }, select: { refNo: true } }),
    ]);

    const byCode = new Map<string, QpPaper>();
    for (const e of entries) {
      const found = byCode.get(e.qpCode);
      if (found) {
        found.alsoFor.push(e.subject.code);
        continue;
      }
      byCode.set(e.qpCode, {
        qpCode: e.qpCode,
        subjectId: e.subjectId,
        code: e.subject.code,
        name: e.subject.name,
        semesterNo: e.subject.semesterNo,
        branchId: e.subject.branchId,
        branch: e.subject.branch.name,
        alsoFor: [],
        examDate: isoDate(e.examDate),
      });
    }
    return {
      cycleId,
      papers: [...byCode.values()],
      offers: offers.map(toOffer),
      nextRefNo: nextRefNo(this.prefix(cycle.year), refs.map((r) => r.refNo)),
    };
  }

  async create(input: QpOfferInput, actorId: number): Promise<QpSettingData> {
    const cycle = await this.checked(input);
    const refNo = input.refNo !== '' ? input.refNo : await this.freshRef(cycle.year, cycle.id);
    try {
      const created = await this.prisma.qpSettingOffer.create({ data: { ...this.fields(input), refNo, createdById: actorId } });
      await this.audit(actorId, 'QP_OFFER_CREATED', created.id, { qpCode: input.qpCode, setName: input.setName, refNo });
    } catch (error) {
      this.translate(error);
    }
    return this.data(cycle.id);
  }

  async update(id: number, input: QpOfferInput, actorId: number): Promise<QpSettingData> {
    const existing = await this.prisma.qpSettingOffer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This request no longer exists. Reload the screen.');
    if (existing.cycleId !== input.cycleId) throw new BadRequestException('A request cannot be moved to another exam cycle.');
    const cycle = await this.checked(input);
    const refNo = input.refNo !== '' ? input.refNo : existing.refNo;
    if (input.reusedFromId === id) throw new BadRequestException('A paper cannot reuse itself.');
    try {
      await this.prisma.qpSettingOffer.update({ where: { id }, data: { ...this.fields(input), refNo } });
      await this.audit(actorId, 'QP_OFFER_UPDATED', id, { qpCode: input.qpCode, setName: input.setName, refNo, received: input.receivedDate !== '' });
    } catch (error) {
      this.translate(error);
    }
    return this.data(cycle.id);
  }

  async remove(id: number, actorId: number): Promise<QpSettingData> {
    const existing = await this.prisma.qpSettingOffer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This request no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.qpSettingOffer.delete({ where: { id } });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'QP_OFFER_DELETED', entity: 'qp_setting_offer', entityId: String(id), details: { qpCode: existing.qpCode, refNo: existing.refNo } },
      });
    });
    return this.data(existing.cycleId);
  }

  /** Earlier requests for the same subject code (any other cycle) and earlier requests to the same setter. */
  async history(subjectId: number | null, setterId: number | null, cycleId: number | null): Promise<QpHistory> {
    const rows = async (where: Prisma.QpSettingOfferWhereInput): Promise<QpHistoryRow[]> => {
      const found = await this.prisma.qpSettingOffer.findMany({
        where: { ...where, ...(cycleId === null ? {} : { cycleId: { not: cycleId } }) },
        include: { cycle: { select: { name: true, year: true } }, subject: { select: { code: true, name: true } }, setter: { select: { name: true } } },
        orderBy: [{ letterDate: 'desc' }, { id: 'desc' }],
        take: 50,
      });
      return found.map((o) => ({
        id: o.id,
        cycleName: o.cycle.name,
        qpCode: o.qpCode,
        subjectCode: o.subject.code,
        subjectName: o.subject.name,
        setName: o.setName,
        setterName: o.setter.name,
        refNo: o.refNo,
        letterDate: isoDate(o.letterDate),
        receivedDate: isoDate(o.receivedDate),
        usage: o.usage as QpUsage | null,
      }));
    };
    let subject: QpHistoryRow[] = [];
    if (subjectId !== null) {
      const s = await this.prisma.subject.findUnique({ where: { id: subjectId }, select: { code: true } });
      if (s) subject = await rows({ subject: { code: s.code } });
    }
    const setter = setterId === null ? [] : await rows({ setterId });
    return { subject, setter };
  }

  /** What the appointment order for one request prints. */
  async order(id: number): Promise<QpOrder> {
    const o = await this.prisma.qpSettingOffer.findUnique({
      where: { id },
      include: {
        cycle: true,
        subject: { include: { branch: { select: { name: true } } } },
        setter: { include: { department: { select: { name: true } } } },
      },
    });
    if (!o) throw new NotFoundException('This request no longer exists. Reload the screen.');
    const get = (key: string) => this.settings.get(key);
    return {
      institution: await this.applications.institution(),
      refNo: o.refNo,
      letterDate: isoDate(o.letterDate),
      expectedDate: isoDate(o.expectedDate),
      setter: { name: o.setter.name, designation: o.setter.designation, institution: o.setter.institution, department: o.setter.department?.name ?? '' },
      examName: o.cycle.name,
      branch: o.subject.branch.name,
      regulation: o.subject.regulation,
      subjectCode: o.subject.code,
      subjectName: o.subject.name,
      durationHours: asNumber(await get('exam.qpDurationHours'), 3),
      maxMarks: o.maxMarks ?? o.subject.externalMax,
      setCount: o.setCount,
      schemeCount: o.schemeCount,
      translation: o.translation,
      instructions: asText(await get('exam.qpLetter.instructions')),
      remuneration: asText(await get('exam.qpLetter.remuneration')),
    };
  }

  private prefix = (year: number) => `QPS/${year}`;

  private async freshRef(year: number, cycleId: number): Promise<string> {
    const refs = await this.prisma.qpSettingOffer.findMany({ where: { cycleId }, select: { refNo: true } });
    return nextRefNo(this.prefix(year), refs.map((r) => r.refNo));
  }

  /** The cycle exists and the paper is on its timetable under that code. */
  private async checked(input: QpOfferInput) {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const entry = await this.prisma.examTimetableEntry.findUnique({ where: { cycleId_subjectId: { cycleId: cycle.id, subjectId: input.subjectId } } });
    if (!entry || entry.qpCode !== input.qpCode) {
      throw new BadRequestException('That question paper is not on this cycle\'s timetable any more. Reload the screen.');
    }
    const setter = await this.prisma.staff.findUnique({ where: { id: input.setterId }, select: { id: true } });
    if (!setter) throw new BadRequestException('Choose the question paper setter from the list.');
    return cycle;
  }

  private fields(input: QpOfferInput) {
    return {
      cycleId: input.cycleId,
      qpCode: input.qpCode,
      subjectId: input.subjectId,
      setName: input.setName,
      setterId: input.setterId,
      letterDate: toDate(input.letterDate)!,
      expectedDate: toDate(input.expectedDate),
      maxMarks: input.maxMarks,
      setCount: input.setCount,
      schemeCount: input.schemeCount,
      translation: input.translation,
      receivedDate: toDate(input.receivedDate),
      usage: input.usage,
      remarks: input.remarks,
      reusedFromId: input.reusedFromId,
    };
  }

  private translate(error: unknown): never {
    const code = (error as { code?: string }).code;
    if (code === 'P2002') {
      const target = JSON.stringify((error as { meta?: { target?: unknown } }).meta?.target ?? '');
      throw new ConflictException(
        target.includes('refNo') ? 'That reference number is already used in this cycle.' : 'This set of the paper already has a request. Choose another set name or edit that request.',
      );
    }
    if (code === 'P2003') throw new BadRequestException('Choose the paper to reuse from the list.');
    throw error;
  }

  private audit(userId: number, action: string, id: number, details: Prisma.InputJsonValue) {
    return this.prisma.auditLog.create({ data: { userId, action, entity: 'qp_setting_offer', entityId: String(id), details } });
  }
}
