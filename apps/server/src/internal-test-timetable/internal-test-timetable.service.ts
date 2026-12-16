import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  studentSemester,
  TIMETABLE_EXCLUDED_CATEGORY,
  type ExamSession,
  type TestBranchRow,
  type TestTimetableData,
  type TestTimetableSaveInput,
  type TestTimetableScreen,
} from '@ems/shared';
import { InternalTestsService } from '../internal-tests/internal-tests.service.js';
import { semesterCycles, toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
const SESSION = { FORENOON: 'FN', AFTERNOON: 'AN' } as const;
const dayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });

/** The internal test (CIA-I and so on) timetable: for each branch of a programme category, the date and session of every paper. */
@Injectable()
export class InternalTestTimetableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tests: InternalTestsService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: the cycles, categories, tests and batches plus the timetable for the starting choice, in one response. */
  async screen(cycleId?: number, testId?: number, batchYear?: number): Promise<TestTimetableScreen> {
    const [allCycles, setup, batchRows] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.tests.screen(),
      // The batches kept under Setup → Entity Setting.
      this.lookups.batches(),
    ]);
    const { cycles, chosen } = semesterCycles(allCycles, cycleId);
    const batches = batchRows;
    const test = setup.tests.find((t) => t.id === testId) ?? setup.tests[0];
    const batch = batchYear ?? batches.find((b) => chosen === undefined || b <= chosen.year) ?? batches[0];
    const data = await this.data(chosen?.id ?? null, test?.id ?? null, batch ?? null);
    return { ...data, cycles: cycles.map(toCycleOption), levels: setup.levels, tests: setup.tests, batches };
  }

  /**
   * The papers of each branch of the test's programme category for the batch: the branch's subjects of the year and of the
   * semester the batch is in during the cycle, in the course-list order, with the saved dates and sessions.
   */
  async data(cycleId: number | null, testId: number | null, batchYear: number | null): Promise<TestTimetableData> {
    const empty: TestTimetableData = { cycleId, testId, batchYear, semesterNo: null, rows: [], holidays: [] };
    if (cycleId === null || testId === null || batchYear === null) return empty;
    const [cycle, test] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: cycleId } }),
      this.prisma.internalTest.findUnique({ where: { id: testId } }),
    ]);
    if (!cycle || !test) return empty;
    const semesterNo = studentSemester(cycle, batchYear, 1);

    const programmes = await this.prisma.programme.findMany({
      select: { id: true, parentId: true, kind: true, name: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    const byId = new Map(programmes.map((p) => [p.id, p]));
    const levelOf = (id: number): number | null => {
      let node = byId.get(id);
      while (node && node.kind !== 'LEVEL') node = node.parentId === null ? undefined : byId.get(node.parentId);
      return node?.id ?? null;
    };
    const branches = programmes.filter((p) => p.kind === 'BRANCH' && levelOf(p.id) === test.levelId);

    const [subjects, entries, holidays] = await Promise.all([
      this.prisma.subject.findMany({
        // Internship subjects are never fetched for the timetable.
        where: { branchId: { in: branches.map((b) => b.id) }, academicYear: cycle.year, semesterNo, category: { not: TIMETABLE_EXCLUDED_CATEGORY } },
        orderBy: [{ serialNo: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.examInternalTimetableEntry.findMany({ where: { cycleId, testId } }),
      this.prisma.holiday.findMany({
        where: { date: { gte: toDate(`${cycle.year}-01-01`), lte: toDate(`${cycle.year + 1}-12-31`) } },
        orderBy: { date: 'asc' },
      }),
    ]);
    const entryOf = new Map(entries.map((e) => [e.subjectId, e]));
    const rows: TestBranchRow[] = branches.map((b) => ({
      branchId: b.id,
      branch: b.name,
      papers: subjects
        .filter((s) => s.branchId === b.id)
        .map((s) => ({
          subjectId: s.id,
          code: s.code,
          name: s.name,
          examDate: isoDate(entryOf.get(s.id)?.examDate ?? null),
          session: entryOf.get(s.id)?.session ?? null,
        })),
    }));
    return {
      cycleId, testId, batchYear, semesterNo, rows,
      holidays: holidays.map((h) => ({ date: isoDate(h.date), nature: h.nature, isFullDay: h.isFullDay })),
    };
  }

  /** Saves dates and sessions; a paper left with neither has its entry removed. */
  async save(input: TestTimetableSaveInput, batchYear: number | null, actorId: number): Promise<TestTimetableData> {
    const [cycle, test] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: input.cycleId } }),
      this.prisma.internalTest.findUnique({ where: { id: input.testId } }),
    ]);
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    if (!test) throw new NotFoundException('Internal test not found');
    const ids = input.entries.map((e) => e.subjectId);
    const found = await this.prisma.subject.count({ where: { id: { in: ids }, category: { not: TIMETABLE_EXCLUDED_CATEGORY } } });
    if (found !== new Set(ids).size) throw new BadRequestException('A subject no longer exists. Reload the screen.');

    await this.prisma.$transaction(async (tx) => {
      for (const e of input.entries) {
        if (e.examDate === '' && e.session === null) {
          await tx.examInternalTimetableEntry.deleteMany({ where: { cycleId: cycle.id, testId: test.id, subjectId: e.subjectId } });
          continue;
        }
        const data = { examDate: e.examDate === '' ? null : toDate(e.examDate), session: e.session as ExamSession | null };
        await tx.examInternalTimetableEntry.upsert({
          where: { cycleId_testId_subjectId: { cycleId: cycle.id, testId: test.id, subjectId: e.subjectId } },
          create: { cycleId: cycle.id, testId: test.id, subjectId: e.subjectId, ...data },
          update: data,
        });
      }
      await tx.auditLog.create({
        data: { userId: actorId, action: 'INTERNAL_TEST_TIMETABLE_SAVED', entity: 'exam_cycle', entityId: String(cycle.id), details: { testId: test.id, papers: input.entries.length } },
      });
    });
    return this.data(cycle.id, test.id, batchYear);
  }

  /** Clears every date and session of the test's papers that the batch's screen shows. */
  async clear(cycleId: number, testId: number, batchYear: number, actorId: number): Promise<TestTimetableData> {
    const current = await this.data(cycleId, testId, batchYear);
    const subjectIds = current.rows.flatMap((r) => r.papers.map((p) => p.subjectId));
    await this.prisma.$transaction(async (tx) => {
      await tx.examInternalTimetableEntry.deleteMany({ where: { cycleId, testId, subjectId: { in: subjectIds } } });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'INTERNAL_TEST_TIMETABLE_CLEARED', entity: 'exam_cycle', entityId: String(cycleId), details: { testId, papers: subjectIds.length } },
      });
    });
    return this.data(cycleId, testId, batchYear);
  }

  async export(cycleId: number, testId: number, batchYear: number): Promise<Buffer> {
    const data = await this.data(cycleId, testId, batchYear);
    const [cycle, test] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: cycleId } }),
      this.prisma.internalTest.findUnique({ where: { id: testId } }),
    ]);
    if (!cycle || !test) throw new NotFoundException('Exam cycle or test not found');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Timetable');
    sheet.addRow([`${test.name} timetable: ${cycle.year} ${cycle.semester === 'ODD' ? 'odd' : 'even'} semester, batch ${batchYear}, semester ${data.semesterNo ?? ''}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['Branch', 'Paper', 'Subject code', 'Subject', 'Date', 'Day', 'Session']).font = { bold: true };
    for (const row of data.rows) {
      row.papers.forEach((p, i) => {
        sheet.addRow([row.branch, i + 1, p.code, p.name, p.examDate, p.examDate ? dayName(p.examDate) : '', p.session ? SESSION[p.session] : '']);
      });
    }
    [28, 7, 14, 36, 12, 12, 9].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    sheet.views = [{ state: 'frozen', ySplit: 3 }];
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
