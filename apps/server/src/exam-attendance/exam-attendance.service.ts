import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { AttendanceData, AttendancePaper, AttendanceSaveInput, AttendanceScreen, AttendanceStudents, DummySetup } from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { SeatingLookupService } from '../seating-plans/seating-lookup.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const SESSION = { FORENOON: 'FN', AFTERNOON: 'AN' } as const;

/** End semester attendance: who was present or absent at each paper. Absentees are left out of dummy numbering. */
@Injectable()
export class ExamAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly applications: ExamApplicationsService,
    private readonly seating: SeatingLookupService,
  ) {}

  async screen(cycleId?: number): Promise<AttendanceScreen> {
    const cycles = await this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] });
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    return { ...(await this.data(chosen?.id ?? null)), cycles: cycles.map(toCycleOption) };
  }

  async data(cycleId: number | null): Promise<AttendanceData> {
    if (cycleId === null) return { cycleId, papers: [] };
    const [entries, counts, marked] = await Promise.all([
      this.prisma.examTimetableEntry.findMany({
        where: { cycleId, NOT: { qpCode: '' } },
        include: { subject: { select: { code: true, name: true } } },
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
      this.prisma.examAttendance.groupBy({ by: ['qpCode', 'present'], where: { cycleId }, _count: { _all: true } }),
    ]);
    const registered = new Map(counts.map((c) => [c.qpCode, c.n]));
    const sheet = (code: string, present: boolean) => marked.find((m) => m.qpCode === code && m.present === present)?._count._all ?? 0;

    const papers = new Map<string, AttendancePaper>();
    for (const e of entries) {
      const found = papers.get(e.qpCode);
      if (found) {
        found.alsoFor.push(e.subject.code);
        continue;
      }
      const present = sheet(e.qpCode, true);
      const absent = sheet(e.qpCode, false);
      papers.set(e.qpCode, {
        qpCode: e.qpCode, subjectCode: e.subject.code, subjectName: e.subject.name, alsoFor: [], examDate: isoDate(e.examDate), session: e.session,
        registered: registered.get(e.qpCode) ?? 0, taken: present + absent > 0, present, absent,
      });
    }
    return { cycleId, papers: [...papers.values()] };
  }

  /** The students registered for the paper in register number order, with their saved attendance (present when not taken). */
  async students(cycleId: number, qpCode: string): Promise<AttendanceStudents> {
    const subjects = await this.prisma.examTimetableEntry.findMany({ where: { cycleId, qpCode }, select: { subjectId: true, examDate: true, session: true } });
    const dated = subjects.find((s) => s.examDate !== null && s.session !== null);
    const plan = dated ? await this.seating.forSession({ cycleId, kind: 'END_SEMESTER', testId: null, date: dated.examDate as Date, session: dated.session as 'FORENOON' | 'AFTERNOON' }) : null;
    const [rows, marks] = await Promise.all([
      this.prisma.nominalRollStudent.findMany({
        where: { roll: { cycleId }, subjects: { some: { subjectId: { in: subjects.map((s) => s.subjectId) } } } },
        select: { studentId: true, student: { select: { name: true, registerNo: true, admissionNo: true } } },
      }),
      this.prisma.examAttendance.findMany({ where: { cycleId, qpCode } }),
    ]);
    const byStudent = new Map(marks.map((m) => [m.studentId, m.present]));
    const seen = new Set<number>();
    const students = rows
      .filter((r) => !seen.has(r.studentId) && seen.add(r.studentId))
      .map((r) => ({ studentId: r.studentId, registerNo: r.student.registerNo ?? r.student.admissionNo, name: r.student.name, present: byStudent.get(r.studentId) ?? true, hallId: plan?.byStudent.get(r.studentId)?.hallId ?? null, hallName: plan?.byStudent.get(r.studentId)?.hallName ?? '', seatNo: plan?.byStudent.get(r.studentId)?.seatNo ?? null }))
      .sort((a, b) => a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }));
    return { qpCode, taken: marks.length > 0, students, halls: plan?.halls ?? [] };
  }

  /** Replaces the paper's attendance sheet. */
  async save(input: AttendanceSaveInput, actorId: number): Promise<AttendanceData> {
    const { students } = await this.students(input.cycleId, input.qpCode);
    if (students.length === 0) throw new NotFoundException('That question paper has no registered students. Reload the screen.');
    const registered = new Set(students.map((s) => s.studentId));
    if (input.entries.some((e) => !registered.has(e.studentId))) throw new BadRequestException('A student is not registered for this paper. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      await tx.examAttendance.deleteMany({ where: { cycleId: input.cycleId, qpCode: input.qpCode } });
      await tx.examAttendance.createMany({
        data: input.entries.map((e) => ({ cycleId: input.cycleId, qpCode: input.qpCode, studentId: e.studentId, present: e.present, markedById: actorId })),
      });
      await tx.auditLog.create({
        data: {
          userId: actorId, action: 'EXAM_ATTENDANCE_SAVED', entity: 'exam_cycle', entityId: String(input.cycleId),
          details: { qpCode: input.qpCode, absent: input.entries.filter((e) => !e.present).length, total: input.entries.length },
        },
      });
    });
    return this.data(input.cycleId);
  }

  async setup(cycleId: number): Promise<DummySetup> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return { institution: await this.applications.institution(), examName: cycle.name };
  }

  /** Absentees, or the barcode label data of those who appeared, as an Excel file. */
  async export(cycleId: number, qpCode: string, kind: 'absentees' | 'labels', hallId: number | null = null): Promise<Buffer> {
    const [{ students: everyone }, paper] = await Promise.all([
      this.students(cycleId, qpCode),
      this.prisma.examTimetableEntry.findFirst({ where: { cycleId, qpCode }, include: { subject: { select: { code: true, name: true } } }, orderBy: { subjectId: 'asc' } }),
    ]);
    const students = hallId === null ? everyone : everyone.filter((s) => s.hallId === hallId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(kind === 'absentees' ? 'Absentees' : 'BC labels');
    const date = isoDate(paper?.examDate ?? null);
    const session = paper?.session ? SESSION[paper.session] : '';
    if (kind === 'absentees') {
      sheet.addRow([`Absentees: ${qpCode} ${paper?.subject.name ?? ''} ${date} ${session}`]).font = { bold: true, size: 13 };
      sheet.addRow([]);
      sheet.addRow(['S.No', 'Register No.', 'Student name']).font = { bold: true };
      students.filter((s) => !s.present).forEach((s, i) => sheet.addRow([i + 1, s.registerNo, s.name]));
      [6, 18, 32].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    } else {
      sheet.addRow(['Register No.', 'Student name', 'Q.P. code', 'Subject code', 'Subject name', 'Date', 'Session']).font = { bold: true };
      students.filter((s) => s.present).forEach((s) => sheet.addRow([s.registerNo, s.name, qpCode, paper?.subject.code ?? '', paper?.subject.name ?? '', date, session]));
      [18, 32, 14, 14, 32, 12, 9].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
