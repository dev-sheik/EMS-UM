import { z } from 'zod';
import type { ApplicationInstitution } from './exam-applications.js';
import type { ExamSession } from './exam-schedule.js';
import type { CycleOption } from './nominal-roll.js';

export type DummyMode = 'ORDERED' | 'RANDOM' | 'SEQUENCE';

/** A question paper of the timetable with how much of it is numbered. */
export interface DummyPaper {
  qpCode: string;
  subjectCode: string;
  subjectName: string;
  /** Other subjects that share the paper's code. */
  alsoFor: string[];
  /** yyyy-mm-dd, or empty */
  examDate: string;
  session: ExamSession | null;
  registered: number;
  /** Students absent, from End Semester Attendance; 0 until attendance is recorded. */
  absent: number;
  appeared: number;
  /** How many students already have a dummy number. */
  numbered: number;
  fromNo: number | null;
  toNo: number | null;
  bookRefNo: string;
}

export interface DummyData {
  cycleId: number | null;
  papers: DummyPaper[];
}

export interface DummyScreen extends DummyData {
  cycles: CycleOption[];
  /** Answer scripts per cover (Exam Settings); empty when not set. */
  scriptsPerCover: number | null;
  /** Dummy number auto shuffle mode (Exam Settings). */
  autoShuffle: boolean;
}

export interface DummyStudent {
  studentId: number;
  registerNo: string;
  name: string;
  /** The saved dummy number, or null while the paper is not numbered. */
  dummyNo: number | null;
}

export interface DummyStudents {
  qpCode: string;
  bookRefNo: string;
  students: DummyStudent[];
}

export interface DummySetup {
  institution: ApplicationInstitution;
  examName: string;
}

export const dummySaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    qpCode: z.string().trim().min(1, { error: 'Choose the question paper' }).max(30),
    bookRefNo: z.string().trim().max(40, { error: 'The B.R.No. can be up to 40 characters' }),
    assignments: z
      .array(z.object({ studentId: z.number().int().positive(), dummyNo: z.number().int().min(1).max(99_999_999) }))
      .min(1, { error: 'There is nothing to save' })
      .max(5000, { error: 'Up to 5000 students can be numbered at once' }),
  })
  .superRefine((v, ctx) => {
    const students = new Set<number>();
    const numbers = new Set<number>();
    v.assignments.forEach((a, i) => {
      if (students.has(a.studentId)) ctx.addIssue({ code: 'custom', path: ['assignments', i], message: 'A student is listed twice' });
      if (numbers.has(a.dummyNo)) ctx.addIssue({ code: 'custom', path: ['assignments', i], message: 'A dummy number is used twice' });
      students.add(a.studentId);
      numbers.add(a.dummyNo);
    });
  });
export type DummySaveInput = z.infer<typeof dummySaveSchema>;

/** Fisher-Yates shuffle of a copy; `random` returns a number in [0, 1). */
function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/**
 * Gives each student a number from `fromNo` upward. Students must already be in register number order.
 * Ordered: in order. Random: the same numbers in a random order. Sequence: students are split into covers of
 * `coverSize` in order and each cover takes one block of consecutive numbers, with the blocks shuffled between covers.
 */
export function assignDummyNumbers(
  studentIds: number[],
  fromNo: number,
  mode: DummyMode,
  coverSize: number,
  random: () => number = Math.random,
): { studentId: number; dummyNo: number }[] {
  const numbers = studentIds.map((_, i) => fromNo + i);
  let order = numbers;
  if (mode === 'RANDOM') {
    order = shuffled(numbers, random);
  } else if (mode === 'SEQUENCE') {
    const size = Math.max(1, coverSize);
    const blocks: number[][] = [];
    for (let i = 0; i < numbers.length; i += size) blocks.push(numbers.slice(i, i + size));
    const pool = shuffled(blocks, random);
    // The last cover may be short: it takes whichever block has the same length.
    const lastShort = blocks.length > 0 && (blocks.at(-1) as number[]).length !== size;
    if (lastShort) {
      const short = blocks.at(-1) as number[];
      const rest = pool.filter((b) => b !== short);
      order = [...rest.flat(), ...short];
    } else {
      order = pool.flat();
    }
  }
  return studentIds.map((studentId, i) => ({ studentId, dummyNo: order[i] as number }));
}

/** The covers of a numbered paper: consecutive scripts grouped `coverSize` at a time, as number ranges. */
export function coverRanges(dummyNumbers: number[], coverSize: number): { cover: number; fromNo: number; toNo: number; count: number }[] {
  const sorted = [...dummyNumbers].sort((a, b) => a - b);
  const size = Math.max(1, coverSize);
  const rows: { cover: number; fromNo: number; toNo: number; count: number }[] = [];
  for (let i = 0; i < sorted.length; i += size) {
    const chunk = sorted.slice(i, i + size);
    rows.push({ cover: rows.length + 1, fromNo: chunk[0] as number, toNo: chunk.at(-1) as number, count: chunk.length });
  }
  return rows;
}
