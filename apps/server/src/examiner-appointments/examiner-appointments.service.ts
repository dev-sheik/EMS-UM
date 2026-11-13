import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  nextRefNo,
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
const toDate = (value: string) => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));

const include = {
  examiner: { select: { name: true, designation: true, collegePhone: true, residentialPhone: true, preferredContact: true } },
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
          department: { select: { name: true } },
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
      examiners: staff.map((s) => ({
        id: s.id, name: s.name, designation: s.designation, department: s.department?.name ?? '', institution: s.institution,
        valuationUg: s.valuationUg, valuationPg: s.valuationPg, practicalUg: s.practicalUg, practicalPg: s.practicalPg,
      })),
    };
  }

  /** The subjects students registered for in the cycle, and the appointments made for them. */
  async data(userId: number, cycleId: number | null): Promise<ExaminerData> {
    const map = await this.access.getAccessMap(userId);
    const contactHidden = map['examiner-appointments'] !== 'FULL';
    const empty: ExaminerData = { cycleId, subjects: [], appointments: [], nextRefNo: '', contactHidden };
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
      boardId: s.boardId, board: s.board?.name ?? '', category: s.category, registered: registered.get(s.id) ?? 0,
    }));
    return {
      cycleId,
      subjects: rows,
      appointments: appointments.map((a) => this.toAppointment(a, contactHidden)),
      nextRefNo: nextRefNo(this.prefix(cycle.year), appointments.map((a) => a.refNo)),
      contactHidden,
    };
  }

  async create(userId: number, input: ExaminerAppointmentInput): Promise<ExaminerData> {
    const cycle = await this.checked(input);
    const refNo = input.refNo !== '' ? input.refNo : await this.freshRef(cycle.year, cycle.id);
    try {
      const created = await this.prisma.examinerAppointment.create({ data: { ...this.fields(input), refNo, createdById: userId } });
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
      await this.prisma.examinerAppointment.update({ where: { id }, data: { ...this.fields(input), refNo: input.refNo !== '' ? input.refNo : existing.refNo } });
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
      },
    });
    if (!a) throw new NotFoundException('This appointment no longer exists. Reload the screen.');
    const scripts = a.scripts ?? (await this.registered(a.cycleId, a.subjectId));
    const remuneration = await this.settings.get('exam.qpLetter.remuneration');
    return {
      institution: await this.applications.institution(),
      refNo: a.refNo,
      letterDate: isoDate(a.letterDate),
      valuationDate: isoDate(a.valuationDate),
      examiner: { name: a.examiner.name, designation: a.examiner.designation, institution: a.examiner.institution, department: a.examiner.department?.name ?? '' },
      examName: a.cycle.name,
      branch: a.subject.branch.name,
      regulation: a.subject.regulation,
      subjectCode: a.subject.code,
      subjectName: a.subject.name,
      mode: a.mode,
      scripts,
      remuneration: typeof remuneration === 'string' ? remuneration : '',
    };
  }

  private prefix = (year: number) => `EXA/${year}`;

  private registered(cycleId: number, subjectId: number): Promise<number> {
    return this.prisma.nominalRollSubject.count({ where: { subjectId, rollStudent: { roll: { cycleId } } } });
  }

  private async freshRef(year: number, cycleId: number): Promise<string> {
    const refs = await this.prisma.examinerAppointment.findMany({ where: { cycleId }, select: { refNo: true } });
    return nextRefNo(this.prefix(year), refs.map((r) => r.refNo));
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
      letterDate: toDate(input.letterDate), valuationDate: toDate(input.valuationDate), scripts: input.scripts,
    };
  }

  private toAppointment(a: Row, contactHidden: boolean): ExaminerAppointment {
    const e = a.examiner;
    const phone = e.preferredContact === 'RESIDENTIAL' ? e.residentialPhone || e.collegePhone : e.collegePhone || e.residentialPhone;
    return {
      id: a.id, cycleId: a.cycleId, subjectId: a.subjectId, mode: a.mode, examinerId: a.examinerId, refNo: a.refNo,
      letterDate: isoDate(a.letterDate), valuationDate: isoDate(a.valuationDate), scripts: a.scripts,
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
