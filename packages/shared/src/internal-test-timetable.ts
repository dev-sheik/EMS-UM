import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ExamSession, ScheduleHoliday } from './exam-schedule.js';
import type { InternalTestRecord, LevelOption } from './internal-tests.js';
import type { CycleOption } from './nominal-roll.js';

/** One paper (subject) of a branch in an internal test, with its date and session. */
export interface TestPaper {
  subjectId: number;
  code: string;
  name: string;
  /** yyyy-mm-dd, or empty */
  examDate: string;
  session: ExamSession | null;
}

/** One branch of the programme category with its papers for the chosen batch, in paper order. */
export interface TestBranchRow {
  branchId: number;
  branch: string;
  papers: TestPaper[];
}

export interface TestTimetableData {
  cycleId: number | null;
  testId: number | null;
  batchYear: number | null;
  /** The semester the batch is in during the cycle. */
  semesterNo: number | null;
  rows: TestBranchRow[];
  holidays: ScheduleHoliday[];
}

export interface TestTimetableScreen extends TestTimetableData {
  cycles: CycleOption[];
  levels: LevelOption[];
  tests: InternalTestRecord[];
  /** Admission years of the students, newest first. */
  batches: number[];
}

export const testTimetableSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    testId: z.number({ error: 'Choose the test' }).int().positive(),
    entries: z
      .array(
        z.object({
          subjectId: z.number().int().positive(),
          examDate: z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real test date' })]),
          session: z.enum(['FORENOON', 'AFTERNOON']).nullable(),
        }),
      )
      .max(5000, { error: 'Up to 5000 papers can be saved at once' }),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<number>();
    v.entries.forEach((e, i) => {
      if (seen.has(e.subjectId)) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'A paper is listed twice' });
      seen.add(e.subjectId);
      if (e.examDate !== '' && e.session === null) {
        ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'Choose the session (FN or AN) for every paper that has a date' });
      }
    });
  });
export type TestTimetableSaveInput = z.infer<typeof testTimetableSaveSchema>;

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Consecutive test days from a start date: Sundays and full-day holidays are skipped. `count` days are returned.
 */
export function workingDays(start: string, count: number, holidays: Set<string>): string[] {
  const days: string[] = [];
  let day = start;
  for (let guard = 0; days.length < count && guard < 400; guard++) {
    const isSunday = new Date(`${day}T00:00:00Z`).getUTCDay() === 0;
    if (!isSunday && !holidays.has(day)) days.push(day);
    day = addDays(day, 1);
  }
  return days;
}
