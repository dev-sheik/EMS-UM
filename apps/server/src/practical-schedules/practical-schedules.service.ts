import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  sessionLabel,
  sittingsOverlap,
  type PracticalCoverSetup,
  type PracticalData,
  type PracticalSchedule,
  type PracticalScheduleInput,
  type PracticalScreen,
  type PracticalSubject,
} from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const dayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
const PRACTICAL_CATEGORIES = ['PRACTICAL', 'THEORY_CUM_PRACTICAL', 'PROJECT_VIVA'] as const;

const include = {
  subject: { include: { branch: { select: { name: true } }, department: { select: { name: true } } } },
  internalExaminer: { select: { name: true } },
  externalExaminer: { select: { name: true } },
} satisfies Prisma.PracticalScheduleInclude;
type Row = Prisma.PracticalScheduleGetPayload<{ include: typeof include }>;

const toSchedule = (r: Row): PracticalSchedule => ({
  id: r.id,
  cycleId: r.cycleId,
  subjectId: r.subjectId,
  batchYear: r.batchYear,
  section: r.section,
  examDate: isoDate(r.examDate),
  session: r.session,
  fromTime: r.fromTime,
  toTime: r.toTime,
  venue: r.venue,
  regFrom: r.regFrom,
  regTo: r.regTo,
  internalExaminerId: r.internalExaminerId,
  externalExaminerId: r.externalExaminerId,
  strength: r.strength,
  subjectCode: r.subject.code,
  subjectName: r.subject.name,
  branchId: r.subject.branchId,
  branch: r.subject.branch.name,
  department: r.subject.department?.name ?? '',
  internalName: r.internalExaminer?.name ?? '',
  externalName: r.externalExaminer?.name ?? '',
});

/** Practical exam schedules: when, where and with whom each practical course sits its exam. */
@Injectable()
export class PracticalSchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly applications: ExamApplicationsService,
  ) {}

  async screen(cycleId?: number): Promise<PracticalScreen> {
    const [cycles, branches, staff, batchRows, sectionRows] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      this.prisma.staff.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, designation: true, category: true, departmentId: true }, orderBy: { name: 'asc' } }),
      this.prisma.student.findMany({ distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } }),
      this.prisma.student.findMany({ distinct: ['section'], where: { NOT: { section: '' } }, select: { section: true }, orderBy: { section: 'asc' } }),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(chosen?.id ?? null);
    return {
      ...data,
      cycles: cycles.map(toCycleOption),
      branches,
      staff,
      batches: batchRows.map((b) => b.academicYear),
      sections: sectionRows.map((s) => s.section),
    };
  }

  /** The practical courses students registered for in the cycle and every sitting already scheduled. */
  async data(cycleId: number | null): Promise<PracticalData> {
    if (cycleId === null) return { cycleId, schedules: [], subjects: [] };
    const registered = await this.prisma.$queryRaw<{ subjectId: number }[]>(Prisma.sql`
      SELECT DISTINCT ns."subjectId" AS "subjectId"
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}`);
    const [subjects, schedules] = await Promise.all([
      this.prisma.subject.findMany({
        where: { id: { in: registered.map((r) => r.subjectId) }, category: { in: [...PRACTICAL_CATEGORIES] } },
        include: { branch: { select: { name: true } }, department: { select: { name: true } } },
        orderBy: [{ branchId: 'asc' }, { semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.practicalSchedule.findMany({ where: { cycleId }, include, orderBy: [{ examDate: 'asc' }, { session: 'asc' }, { id: 'asc' }] }),
    ]);
    const options: PracticalSubject[] = subjects.map((s) => ({
      subjectId: s.id, code: s.code, name: s.name, semesterNo: s.semesterNo, batchYear: s.academicYear, branchId: s.branchId, branch: s.branch.name, department: s.department?.name ?? '', departmentId: s.departmentId,
    }));
    return { cycleId, schedules: schedules.map(toSchedule), subjects: options };
  }

  async create(input: PracticalScheduleInput, actorId: number): Promise<PracticalData> {
    await this.checked(input, null);
    const strength = input.strength ?? (await this.count(input));
    const created = await this.prisma.practicalSchedule.create({ data: { ...this.fields(input), strength, createdById: actorId } });
    await this.audit(actorId, 'PRACTICAL_SCHEDULED', created.id, { subjectId: input.subjectId, date: input.examDate });
    return this.data(input.cycleId);
  }

  async update(id: number, input: PracticalScheduleInput, actorId: number): Promise<PracticalData> {
    const existing = await this.prisma.practicalSchedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This sitting no longer exists. Reload the screen.');
    if (existing.cycleId !== input.cycleId) throw new BadRequestException('A sitting cannot be moved to another exam cycle.');
    await this.checked(input, id);
    const strength = input.strength ?? (await this.count(input));
    await this.prisma.practicalSchedule.update({ where: { id }, data: { ...this.fields(input), strength } });
    await this.audit(actorId, 'PRACTICAL_SCHEDULE_UPDATED', id, { subjectId: input.subjectId, date: input.examDate });
    return this.data(input.cycleId);
  }

  async remove(id: number, actorId: number): Promise<PracticalData> {
    const existing = await this.prisma.practicalSchedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('This sitting no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.practicalSchedule.delete({ where: { id } });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PRACTICAL_SCHEDULE_DELETED', entity: 'practical_schedule', entityId: String(id), details: { subjectId: existing.subjectId } },
      });
    });
    return this.data(existing.cycleId);
  }

  /** How many students the section and register number range hold, for a sitting being set up. */
  async count(input: Pick<PracticalScheduleInput, 'cycleId' | 'subjectId' | 'batchYear' | 'section' | 'regFrom' | 'regTo'>): Promise<number> {
    const rows = await this.prisma.nominalRollStudent.findMany({
      where: {
        roll: { cycleId: input.cycleId, batchYear: input.batchYear },
        subjects: { some: { subjectId: input.subjectId } },
        ...(input.section === '' ? {} : { student: { section: { equals: input.section, mode: 'insensitive' as const } } }),
      },
      select: { student: { select: { registerNo: true, admissionNo: true } } },
    });
    return rows.filter((r) => {
      const reg = r.student.registerNo ?? r.student.admissionNo;
      return (input.regFrom === '' || reg >= input.regFrom) && (input.regTo === '' || reg <= input.regTo);
    }).length;
  }

  async coverSetup(cycleId: number): Promise<PracticalCoverSetup> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return { institution: await this.applications.institution(), examName: cycle.name };
  }

  async export(cycleId: number): Promise<Buffer> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const { schedules } = await this.data(cycleId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Practical exams');
    sheet.addRow([`Practical examination schedule: ${cycle.name}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['S.No', 'Batch', 'Department', 'Code', 'Course name', 'Section', 'Date', 'Day', 'Session', 'From', 'To', 'Reg. from', 'Reg. to', 'Internal', 'External', 'Venue', 'Strength']).font = { bold: true };
    schedules.forEach((s, i) => {
      sheet.addRow([i + 1, s.batchYear, s.department, s.subjectCode, s.subjectName, s.section, s.examDate, dayName(s.examDate), sessionLabel(s.session), s.fromTime, s.toTime, s.regFrom, s.regTo, s.internalName, s.externalName, s.venue, s.strength]);
    });
    [6, 8, 22, 12, 32, 9, 12, 12, 8, 8, 8, 14, 14, 22, 22, 22, 9].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    sheet.views = [{ state: 'frozen', ySplit: 3 }];
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** The cycle, course and people exist; nobody and nowhere is double-booked; no student gets two sittings of one course. */
  private async checked(input: PracticalScheduleInput, ignoreId: number | null): Promise<void> {
    const [cycle, subject] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: input.cycleId } }),
      this.prisma.subject.findUnique({ where: { id: input.subjectId } }),
    ]);
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    if (!subject || !(PRACTICAL_CATEGORIES as readonly string[]).includes(subject.category)) throw new BadRequestException('Choose a practical course from the list.');
    const people = [input.internalExaminerId, input.externalExaminerId].filter((x): x is number => x !== null);
    if (people.length > 0 && (await this.prisma.staff.count({ where: { id: { in: people } } })) !== people.length) {
      throw new BadRequestException('Choose the examiners from the list.');
    }

    const sameSlot = await this.prisma.practicalSchedule.findMany({
      where: { cycleId: input.cycleId, examDate: toDate(input.examDate), session: input.session, ...(ignoreId === null ? {} : { NOT: { id: ignoreId } }) },
      include: { subject: { select: { code: true } } },
    });
    for (const other of sameSlot) {
      const where = `${other.subject.code} on ${input.examDate} (${sessionLabel(input.session)})`;
      if (input.venue !== '' && other.venue.toLowerCase() === input.venue.toLowerCase()) {
        throw new ConflictException(`${input.venue} is already used for ${where}.`);
      }
      const busy = people.find((p) => p === other.internalExaminerId || p === other.externalExaminerId);
      if (busy !== undefined) throw new ConflictException(`An examiner you chose is already on duty for ${where}.`);
    }

    const same = await this.prisma.practicalSchedule.findMany({
      where: { cycleId: input.cycleId, subjectId: input.subjectId, batchYear: input.batchYear, ...(ignoreId === null ? {} : { NOT: { id: ignoreId } }) },
    });
    if (same.some((o) => sittingsOverlap(o, input))) {
      throw new ConflictException('Another sitting of this course already covers some of these students. Change the section or the register number range.');
    }
  }

  private fields(input: PracticalScheduleInput) {
    return {
      cycleId: input.cycleId, subjectId: input.subjectId, batchYear: input.batchYear, section: input.section,
      examDate: toDate(input.examDate), session: input.session, fromTime: input.fromTime, toTime: input.toTime, venue: input.venue,
      regFrom: input.regFrom, regTo: input.regTo, internalExaminerId: input.internalExaminerId, externalExaminerId: input.externalExaminerId,
    };
  }

  private audit(userId: number, action: string, id: number, details: Prisma.InputJsonValue) {
    return this.prisma.auditLog.create({ data: { userId, action, entity: 'practical_schedule', entityId: String(id), details } });
  }
}
