import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type {
  DummySetup,
  TestAttendanceData,
  TestAttendancePaper,
  TestAttendanceSaveInput,
  TestAttendanceScreen,
  TestAttendanceStudents,
} from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { SeatingLookupService } from '../seating-plans/seating-lookup.service.js';
import { InternalTestsService } from '../internal-tests/internal-tests.service.js';
import { internalTestStudents } from '../internal-tests/test-students.js';
import { semesterCycles, toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const SESSION = { FORENOON: 'FN', AFTERNOON: 'AN' } as const;

/** Internal test attendance: who was present at each subject of an internal test (CIA-I and so on). */
@Injectable()
export class TestAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tests: InternalTestsService,
    private readonly applications: ExamApplicationsService,
    private readonly seating: SeatingLookupService,
  ) {}

  async screen(cycleId?: number, testId?: number): Promise<TestAttendanceScreen> {
    const [allCycles, setup] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.tests.screen(),
    ]);
    const { cycles, chosen } = semesterCycles(allCycles, cycleId);
    const test = setup.tests.find((t) => t.id === testId) ?? setup.tests.find((t) => t.hasAttendance) ?? setup.tests[0];
    const data = await this.data(chosen?.id ?? null, test?.id ?? null);
    return { ...data, cycles: cycles.map(toCycleOption), tests: setup.tests };
  }

  /** The subjects dated on the test's timetable, with their registered students and attendance counts. */
  async data(cycleId: number | null, testId: number | null): Promise<TestAttendanceData> {
    if (cycleId === null || testId === null) return { cycleId, testId, papers: [] };
    const [entries, marked] = await Promise.all([
      this.prisma.examInternalTimetableEntry.findMany({
        where: { cycleId, testId, NOT: { examDate: null } },
        include: { subject: { select: { code: true, name: true, branch: { select: { name: true } } } } },
        orderBy: [{ examDate: 'asc' }, { session: 'asc' }, { subject: { code: 'asc' } }],
      }),
      this.prisma.internalTestAttendance.groupBy({ by: ['subjectId', 'present'], where: { cycleId, testId }, _count: { _all: true } }),
    ]);
    const qpRows = await this.prisma.subjectQpCode.findMany({ where: { subjectCode: { in: entries.map((e) => e.subject.code) } }, select: { subjectCode: true, qpCode: true } });
    const qpOf = new Map(qpRows.map((q) => [q.subjectCode, q.qpCode]));
    const registered = new Map<number, number>();
    for (const r of await internalTestStudents(this.prisma, cycleId, entries.map((e) => e.subjectId))) {
      registered.set(r.subjectId, (registered.get(r.subjectId) ?? 0) + 1);
    }
    const sheet = (id: number, present: boolean) => marked.find((m) => m.subjectId === id && m.present === present)?._count._all ?? 0;
    const papers: TestAttendancePaper[] = entries.map((e) => {
      const present = sheet(e.subjectId, true);
      const absent = sheet(e.subjectId, false);
      return {
        subjectId: e.subjectId, subjectCode: e.subject.code, qpCode: qpOf.get(e.subject.code) ?? '', subjectName: e.subject.name, branch: e.subject.branch.name, examDate: isoDate(e.examDate),
        session: e.session, registered: registered.get(e.subjectId) ?? 0, taken: present + absent > 0, present, absent,
      };
    });
    return { cycleId, testId, papers };
  }

  /** Every student who writes the subject (its branch and semester, no nominal roll) in register number order, with their saved attendance (present when not taken). */
  async students(cycleId: number, testId: number, subjectId: number): Promise<TestAttendanceStudents> {
    const [writers, marks] = await Promise.all([
      internalTestStudents(this.prisma, cycleId, [subjectId]),
      this.prisma.internalTestAttendance.findMany({ where: { cycleId, testId, subjectId } }),
    ]);
    const rows = writers.map((w) => ({ studentId: w.student.id, student: w.student }));
    const entry = await this.prisma.examInternalTimetableEntry.findUnique({ where: { cycleId_testId_subjectId: { cycleId, testId, subjectId } } });
    const plan = entry?.examDate && entry.session ? await this.seating.forSession({ cycleId, kind: 'INTERNAL_TEST', testId, date: entry.examDate, session: entry.session }) : null;
    const byStudent = new Map(marks.map((m) => [m.studentId, m.present]));
    const seen = new Set<number>();
    const students = rows
      .filter((r) => !seen.has(r.studentId) && seen.add(r.studentId))
      .map((r) => ({ studentId: r.studentId, registerNo: r.student.registerNo ?? r.student.admissionNo, name: r.student.name, present: byStudent.get(r.studentId) ?? true, hallId: plan?.byStudent.get(r.studentId)?.hallId ?? null, hallName: plan?.byStudent.get(r.studentId)?.hallName ?? '', seatNo: plan?.byStudent.get(r.studentId)?.seatNo ?? null }))
      .sort((a, b) => a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }));
    return { taken: marks.length > 0, students, halls: plan?.halls ?? [] };
  }

  /** Replaces the subject's attendance sheet. */
  async save(input: TestAttendanceSaveInput, actorId: number): Promise<TestAttendanceData> {
    const [{ students }, entry] = await Promise.all([
      this.students(input.cycleId, input.testId, input.subjectId),
      this.prisma.examInternalTimetableEntry.findUnique({ where: { cycleId_testId_subjectId: { cycleId: input.cycleId, testId: input.testId, subjectId: input.subjectId } } }),
    ]);
    if (!entry || entry.examDate === null) throw new BadRequestException('That subject is not on the test timetable any more. Reload the screen.');
    if (students.length === 0) throw new NotFoundException('No student of that subject\'s branch is in its semester. Reload the screen.');
    const registered = new Set(students.map((s) => s.studentId));
    if (input.entries.some((e) => !registered.has(e.studentId))) throw new BadRequestException('A student does not write this subject. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      const where = { cycleId: input.cycleId, testId: input.testId, subjectId: input.subjectId };
      await tx.internalTestAttendance.deleteMany({ where });
      await tx.internalTestAttendance.createMany({ data: input.entries.map((e) => ({ ...where, studentId: e.studentId, present: e.present, markedById: actorId })) });
      await tx.auditLog.create({
        data: {
          userId: actorId, action: 'TEST_ATTENDANCE_SAVED', entity: 'exam_cycle', entityId: String(input.cycleId),
          details: { testId: input.testId, subjectId: input.subjectId, absent: input.entries.filter((e) => !e.present).length, total: input.entries.length },
        },
      });
    });
    return this.data(input.cycleId, input.testId);
  }

  async setup(cycleId: number): Promise<DummySetup> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    return { institution: await this.applications.institution(), examName: cycle.name };
  }

  /** The full attendance list of one subject as an Excel file. */
  async export(cycleId: number, testId: number, subjectId: number, hallId: number | null = null): Promise<Buffer> {
    const [{ students: everyone }, entry] = await Promise.all([
      this.students(cycleId, testId, subjectId),
      this.prisma.examInternalTimetableEntry.findUnique({
        where: { cycleId_testId_subjectId: { cycleId, testId, subjectId } },
        include: { subject: { select: { code: true, name: true } }, test: { select: { name: true } } },
      }),
    ]);
    const students = hallId === null ? everyone : everyone.filter((s) => s.hallId === hallId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Attendance');
    sheet.addRow([`${entry?.test.name ?? ''} attendance: ${entry?.subject.code ?? ''} ${entry?.subject.name ?? ''} ${isoDate(entry?.examDate ?? null)} ${entry?.session ? SESSION[entry.session] : ''}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['S.No', 'Register No.', 'Name of the student', 'Attendance']).font = { bold: true };
    students.forEach((s, i) => sheet.addRow([i + 1, s.registerNo, s.name, s.present ? 'Present' : 'Absent']));
    [6, 18, 32, 12].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
