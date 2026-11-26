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
  /** The paper's B.R.No. (bundle reference number): given by the paper's place in the cycle's exam order, kept once saved. */
  bundleRefNo: string;
  /** The programmes of the subjects that share the paper, for example B.TECH-AIDS; several are joined with a comma. */
  programmes: string;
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
  /** The paper's B.R.No., the same as in the papers list. */
  bundleRefNo: string;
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

/**
 * The start of the cycle's B.R.Nos: BR, the last two digits of the cycle's year, then OS (odd semester end exam),
 * ES (even semester end exam) or SP (supplementary), for example BR26ES. A number from 001 follows, as in BR26ES001.
 */
export function bundleRefPrefix(cycle: { year: number; semester: 'ODD' | 'EVEN'; term: 'END_SEMESTER' | 'SUPPLEMENTARY' }): string {
  const kind = cycle.term === 'SUPPLEMENTARY' ? 'SP' : cycle.semester === 'ODD' ? 'OS' : 'ES';
  return `BR${String(cycle.year % 100).padStart(2, '0')}${kind}`;
}

/**
 * The B.R.No. of every paper of a cycle. `papers` come in exam order (date, session, Q.P. code): the first paper is
 * 001, the next 002 and so on, so a day's papers are numbered one after another and the next day carries on. A paper
 * whose numbering is already saved keeps its saved B.R.No.; the others take their place in the order, skipping a
 * number a saved paper already holds, so no two papers share one.
 */
export function assignBundleRefs(prefix: string, papers: readonly { qpCode: string; saved: string }[]): Map<string, string> {
  const taken = new Set<number>();
  for (const p of papers) {
    const m = p.saved.startsWith(prefix) ? /^\d{3,}$/.exec(p.saved.slice(prefix.length)) : null;
    if (m) taken.add(Number(m[0]));
  }
  const refs = new Map<string, string>();
  papers.forEach((p, i) => {
    if (p.saved !== '') {
      refs.set(p.qpCode, p.saved);
      return;
    }
    let n = i + 1;
    while (taken.has(n)) n++;
    taken.add(n);
    refs.set(p.qpCode, `${prefix}${String(n).padStart(3, '0')}`);
  });
  return refs;
}

/** Fisher-Yates shuffle of a copy; `random` returns a number in [0, 1). */
function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Sequence shuffle works in runs of this many consecutive dummy numbers. */
export const SEQUENCE_BLOCK = 10;

/**
 * Gives each student a number from `fromNo` upward. Students must already be in register number order.
 * Ordered: in order. Random: the same numbers in a random order. Sequence: students are taken in order, ten at a time,
 * and each ten gets one run of ten consecutive numbers; the runs themselves are picked in a random order.
 */
export function assignDummyNumbers(
  studentIds: number[],
  fromNo: number,
  mode: DummyMode,
  random: () => number = Math.random,
): { studentId: number; dummyNo: number }[] {
  const numbers = studentIds.map((_, i) => fromNo + i);
  let order = numbers;
  if (mode === 'RANDOM') {
    order = shuffled(numbers, random);
  } else if (mode === 'SEQUENCE') {
    const blocks: number[][] = [];
    for (let i = 0; i < numbers.length; i += SEQUENCE_BLOCK) blocks.push(numbers.slice(i, i + SEQUENCE_BLOCK));
    // A last run that is short keeps the last numbers, so only the full runs are shuffled among themselves.
    const lastShort = blocks.length > 0 && (blocks.at(-1) as number[]).length !== SEQUENCE_BLOCK;
    const short = lastShort ? (blocks.pop() as number[]) : [];
    let pool = shuffled(blocks, random);
    // A shuffle that lands on the original order would look like Ordered: move the first run to the end instead.
    if (pool.length > 1 && pool.every((b, i) => b === blocks[i])) pool = [...pool.slice(1), pool[0] as number[]];
    order = [...pool.flat(), ...short];
  }
  return studentIds.map((studentId, i) => ({ studentId, dummyNo: order[i] as number }));
}

/** Whether a sequence shuffle can change anything: it needs at least two full runs of ten numbers. */
export function canSequenceShuffle(students: number): boolean {
  return Math.floor(students / SEQUENCE_BLOCK) >= 2;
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
