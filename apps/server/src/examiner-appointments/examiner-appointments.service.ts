import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  examinerRefNo,
  refTermOf,
  type ValuationDate,
  type ExaminerAppointment,
  type ExaminerAppointmentInput,
  type ExaminerData,
  type ExaminerLetter,
  type ExaminerScreen,
  type ExaminerSubject,
} from '@ems/shared';
import { AccessService } from '../access/access.service.js';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const toDate = (value: string) => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));

const include = {
  examiner: { select: { name: true, designation: true, collegePhone: true, residentialPhone: true, preferredContact: true } },
  dates: { orderBy: [{ date: 'asc' }, { session: 'asc' }] },
} satisfies Prisma.ExaminerAppointmentInclude;
type Row = Prisma.ExaminerAppointmentGetPayload<{ include: typeof include }>;

/** Examiner appointments: who values the answer scripts of each subject of an exam cycle. */
@Injectable()
export class ExaminerAppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
    private readonly applications: ExamApplicationsService,
    private readonly access: AccessService,
  ) {}

  async screen(userId: number, cycleId?: number): Promise<ExaminerScreen> {
    const [cycles, branches, boards, staff] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      this.lookups.boards(),
      this.prisma.staff.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true, name: true, designation: true, institution: true, valuationUg: true, valuationPg: true, practicalUg: true, practicalPg: true,
          category: true, qualification: true, yearsOfExperience: true, collegeEmail: true, residentialEmail: true, collegePhone: true, residentialPhone: true,
          department: { select: { name: true } },
          board: { select: { name: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(userId, chosen?.id ?? null);
    return {
      ...data,
      cycles: cycles.map(toCycleOption),
      branches,
      boards,
      departments: [...new Set([...(await this.lookups.departments()), ...boards].map((d) => d.name))].sort((a, b) => a.localeCompare(b)),
      examiners: staff.map((s) => ({
        id: s.id, name: s.name, designation: s.designation, department: s.department?.name ?? s.board?.name ?? '', institution: s.institution,
        category: s.category, qualification: s.qualification, yearsOfExperience: s.yearsOfExperience,
        email: data.contactHidden ? '' : s.collegeEmail || s.residentialEmail, phone: data.contactHidden ? '' : s.collegePhone || s.residentialPhone,
        valuationUg: s.valuationUg, valuationPg: s.valuationPg, practicalUg: s.practicalUg, practicalPg: s.practicalPg,
      })),
    };
  }

  /** The subjects students registered for in the cycle, and the appointments made for them. */
  async data(userId: number, cycleId: number | null): Promise<ExaminerData> {
    const map = await this.access.getAccessMap(userId);
    const contactHidden = map['examiner-appointments'] !== 'FULL';
    const empty: ExaminerData = { cycleId, subjects: [], appointments: [], refBase: '', refTerm: '', refs: [], contactHidden };
    if (cycleId === null) return empty;
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) return empty;

    const counts = await this.prisma.$queryRaw<{ subjectId: number; n: number }[]>(Prisma.sql`
      SELECT ns."subjectId" AS "subjectId", COUNT(*)::int AS n
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}
      GROUP BY ns."subjectId"`);
    const registered = new Map(counts.map((c) => [c.subjectId, c.n]));
    const [subjects, appointments] = await Promise.all([
      this.prisma.subject.findMany({
        where: { id: { in: [...registered.keys()] } },
        include: { branch: { select: { name: true } }, board: { select: { name: true } } },
        orderBy: [{ branchId: 'asc' }, { semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.examinerAppointment.findMany({ where: { cycleId }, include, orderBy: [{ subjectId: 'asc' }, { id: 'asc' }] }),
    ]);
    const rows: ExaminerSubject[] = subjects.map((s) => ({
      subjectId: s.id, code: s.code, name: s.name, semesterNo: s.semesterNo, branchId: s.branchId, branch: s.branch.name,
      boardId: s.boardId, board: s.board?.name ?? '', category: s.category, registered: registered.get(s.id) ?? 0, scripts: registered.get(s.id) ?? 0,
    }));
    return {
      cycleId,
      subjects: rows,
      appointments: appointments.map((a) => this.toAppointment(a, contactHidden)),
      refBase: `${await this.settings.institutionShortName()}/COE`,
      refTerm: refTermOf(cycle),
      refs: appointments.map((a) => a.refNo),
      contactHidden,
    };
  }

  async create(userId: number, input: ExaminerAppointmentInput): Promise<ExaminerData> {
    const cycle = await this.checked(input);
    const refNo = input.refNo !== '' ? input.refNo : await this.freshRef(cycle, input);
    try {
      const created = await this.prisma.examinerAppointment.create({ data: { ...this.fields(input), refNo, createdById: userId, dates: { create: this.dateRows(input.dates) } } });
      await this.audit(userId, 'EXAMINER_APPOINTED', created.id, { subjectId: input.subjectId, examinerId: input.examinerId, refNo });
    } catch (error) {
      this.translate(error);
    }
    return this.data(userId, cycle.id);
  }

  async update(userId: number, id: number, input: ExaminerAppointmentInput): Promise<ExaminerData> {
    const existing = await this.prisma.examinerAppointment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This appointment no longer exists. Reload the screen.');
    if (existing.cycleId !== input.cycleId) throw new BadRequestException('An appointment cannot be moved to another exam cycle.');
    const cycle = await this.checked(input);
    try {
      await this.prisma.examinerAppointment.update({
        where: { id },
        data: { ...this.fields(input), refNo: input.refNo !== '' ? input.refNo : existing.refNo, dates: { deleteMany: {}, create: this.dateRows(input.dates) } },
      });
      await this.audit(userId, 'EXAMINER_APPOINTMENT_UPDATED', id, { subjectId: input.subjectId, examinerId: input.examinerId });
    } catch (error) {
      this.translate(error);
    }
    return this.data(userId, cycle.id);
  }

  async remove(userId: number, id: number): Promise<ExaminerData> {
    const existing = await this.prisma.examinerAppointment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This appointment no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.examinerAppointment.delete({ where: { id } });
      await tx.auditLog.create({
        data: { userId, action: 'EXAMINER_APPOINTMENT_DELETED', entity: 'examiner_appointment', entityId: String(id), details: { refNo: existing.refNo } },
      });
    });
    return this.data(userId, existing.cycleId);
  }

  async letter(id: number): Promise<ExaminerLetter> {
    const a = await this.prisma.examinerAppointment.findUnique({
      where: { id },
      include: {
        cycle: true,
        subject: { include: { branch: { select: { name: true } } } },
        examiner: { include: { department: { select: { name: true } } } },
        dates: { orderBy: [{ date: 'asc' }, { session: 'asc' }] },
      },
    });
    if (!a) throw new NotFoundException('This appointment no longer exists. Reload the screen.');
    const scripts = a.scripts ?? (await this.registered(a.cycleId, a.subjectId));
    const remuneration = await this.settings.get('exam.qpLetter.remuneration');
    return {
      institution: await this.applications.institution(),
      refNo: a.refNo,
      letterDate: isoDate(a.letterDate),
      valuationDates: a.dates.map((d): ValuationDate => ({ date: isoDate(d.date), session: d.session })),
      examiner: {
        name: a.examiner.name, designation: a.examiner.designation, institution: a.examiner.institution, department: a.examiner.department?.name ?? '',
        address: a.examiner.collegeAddress,
        phone: a.examiner.preferredContact === 'RESIDENTIAL' ? a.examiner.residentialPhone || a.examiner.collegePhone : a.examiner.collegePhone || a.examiner.residentialPhone,
        email: a.examiner.preferredContact === 'RESIDENTIAL' ? a.examiner.residentialEmail || a.examiner.collegeEmail : a.examiner.collegeEmail || a.examiner.residentialEmail,
      },
      examName: a.cycle.name,
      termName: a.cycle.term === 'SUPPLEMENTARY' ? 'Supplementary' : 'End Semester',
      examMonths: `${a.cycle.semester === 'ODD' ? 'NOVEMBER/DECEMBER' : 'APRIL/MAY'} ${a.cycle.year}`,
      institutionPhone: text(await this.settings.get('institution.phone')),
      institutionEmail: text(await this.settings.get('institution.email')),
      coeName: text(await this.settings.get('institution.coeName')),
      sessionTimes: {
        forenoon: text(await this.settings.get('exam.forenoonTime')) || '09:30 AM TO 12:30 PM',
        afternoon: text(await this.settings.get('exam.afternoonTime')) || '01:30 PM TO 04:30 PM',
      },
      branch: a.subject.branch.name,
      regulation: a.subject.regulation,
      subjectCode: a.subject.code,
      subjectName: a.subject.name,
      mode: a.mode,
      scripts,
      remuneration: typeof remuneration === 'string' ? remuneration : '',
    };
  }

  private registered(cycleId: number, subjectId: number): Promise<number> {
    return this.prisma.nominalRollSubject.count({ where: { subjectId, rollStudent: { roll: { cycleId } } } });
  }

  private async freshRef(cycle: { id: number; year: number; semester: 'ODD' | 'EVEN'; term: 'END_SEMESTER' | 'SUPPLEMENTARY' }, input: ExaminerAppointmentInput): Promise<string> {
    const [refs, subject] = await Promise.all([
      this.prisma.examinerAppointment.findMany({ where: { cycleId: cycle.id }, select: { refNo: true } }),
      this.prisma.subject.findUnique({ where: { id: input.subjectId }, select: { board: { select: { name: true } } } }),
    ]);
    return examinerRefNo(`${await this.settings.institutionShortName()}/COE`, subject?.board?.name ?? '', input.mode, refTermOf(cycle), refs.map((r) => r.refNo));
  }

  private dateRows(dates: ValuationDate[]) {
    return dates.map((d) => ({ date: toDate(d.date)!, session: d.session }));
  }

  private async checked(input: ExaminerAppointmentInput) {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    if ((await this.registered(cycle.id, input.subjectId)) === 0) throw new BadRequestException('Nobody has registered for that subject in this cycle.');
    if (!(await this.prisma.staff.findUnique({ where: { id: input.examinerId }, select: { id: true } }))) {
      throw new BadRequestException('Choose the examiner from the list.');
    }
    return cycle;
  }

  private fields(input: ExaminerAppointmentInput) {
    return {
      cycleId: input.cycleId, subjectId: input.subjectId, mode: input.mode, examinerId: input.examinerId,
      letterDate: toDate(input.letterDate),
      valuationDate: toDate([...input.dates].map((d) => d.date).sort()[0] ?? ''),
      scripts: input.scripts,
    };
  }

  private toAppointment(a: Row, contactHidden: boolean): ExaminerAppointment {
    const e = a.examiner;
    const phone = e.preferredContact === 'RESIDENTIAL' ? e.residentialPhone || e.collegePhone : e.collegePhone || e.residentialPhone;
    return {
      id: a.id, cycleId: a.cycleId, subjectId: a.subjectId, mode: a.mode, examinerId: a.examinerId, refNo: a.refNo,
      letterDate: isoDate(a.letterDate), valuationDate: isoDate(a.valuationDate), scripts: a.scripts,
      dates: a.dates.map((d): ValuationDate => ({ date: isoDate(d.date), session: d.session })),
      examinerName: e.name, examinerDesignation: e.designation, contact: contactHidden ? '' : phone,
    };
  }

  private translate(error: unknown): never {
    if ((error as { code?: string }).code === 'P2002') {
      const target = JSON.stringify((error as { meta?: { target?: unknown } }).meta?.target ?? '');
      throw new ConflictException(target.includes('refNo') ? 'That reference number is already used in this cycle.' : 'This examiner is already appointed for this subject.');
    }
    throw error;
  }

  private audit(userId: number, action: string, id: number, details: Prisma.InputJsonValue) {
    return this.prisma.auditLog.create({ data: { userId, action, entity: 'examiner_appointment', entityId: String(id), details } });
  }
}
