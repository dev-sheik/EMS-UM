import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import { allocatableSeats, seatGrid, type ExamHallInput } from './exam-halls.js';
import type { ExamSession } from './exam-schedule.js';
import type { InternalTestRecord } from './internal-tests.js';
import type { CycleOption } from './nominal-roll.js';

export const SEATING_PATTERNS = [
  { value: 'FIT', label: 'FIT' },
  { value: 'AB_AB', label: 'A,B → A,B' },
  { value: 'AB_BA', label: 'A,B → B,A' },
  { value: 'AA_BB', label: 'A,A → B,B' },
] as const;
export type SeatingPattern = (typeof SEATING_PATTERNS)[number]['value'];

export const SEATING_ARRANGEMENTS = [
  { value: 'NONE', label: 'None' },
  { value: 'BRANCH', label: 'Branch' },
  { value: 'SECTION', label: 'Section' },
  { value: 'GENDER', label: 'Gender' },
] as const;
export type SeatingArrangement = (typeof SEATING_ARRANGEMENTS)[number]['value'];

export const HALL_FILL_ORDERS = [
  { value: 'AS_SELECTED', label: 'As selected' },
  { value: 'NAME', label: 'By name' },
  { value: 'CAPACITY', label: 'By capacity' },
] as const;
export type HallFillOrder = (typeof HALL_FILL_ORDERS)[number]['value'];

export type SeatingKind = 'END_SEMESTER' | 'INTERNAL_TEST';

/* ---------- the data a plan is made from ---------- */

export interface SeatStudent {
  studentId: number;
  registerNo: string;
  name: string;
  /** The paper the student writes in this session: a question paper code, or S<subjectId> when the paper has none. */
  paperKey: string;
  branch: string;
  section: string;
  gender: 'MALE' | 'FEMALE' | '';
}

export interface SeatPaper {
  paperKey: string;
  /** What to show: the question paper code, or the subject code. */
  label: string;
  /** Subjects that share the paper. */
  subjects: string[];
  count: number;
}

export type SeatHall = Pick<ExamHallInput, 'rowCount' | 'columnCount' | 'numberingOrder' | 'direction' | 'occupants' | 'damagedSeats'> & { id: number; name: string };

export interface SeatAllotment {
  hallId: number;
  row: number;
  column: number;
  seatNo: number;
  studentId: number;
  paperKey: string;
}

export interface HallUse {
  hallId: number;
  /** Seats students can be given (damaged seats left out). */
  capacity: number;
  used: number;
  unused: number;
}

export interface SeatingResult {
  allotments: SeatAllotment[];
  halls: HallUse[];
  required: number;
  available: number;
  /** Students who did not get a seat because the halls are too small. */
  unseated: SeatStudent[];
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The students of one paper in seating order: by the arrangement first, then by register number. */
export function orderStudents(students: readonly SeatStudent[], arrangement: SeatingArrangement): SeatStudent[] {
  const key = (s: SeatStudent) => (arrangement === 'BRANCH' ? s.branch : arrangement === 'SECTION' ? s.section : arrangement === 'GENDER' ? s.gender : '');
  return [...students].sort((a, b) => natural(key(a), key(b)) || natural(a.registerNo, b.registerNo));
}

/** Halls in the order they are filled. As selected keeps the given order. */
export function orderHalls<T extends { name: string; occupants: number }>(halls: readonly T[], order: HallFillOrder): T[] {
  if (order === 'NAME') return [...halls].sort((a, b) => natural(a.name, b.name));
  if (order === 'CAPACITY') return [...halls].sort((a, b) => b.occupants - a.occupants || natural(a.name, b.name));
  return [...halls];
}

interface Cursor {
  hall: number;
  /** Index into the hall's allocatable seats. */
  seat: number;
}

/**
 * Seats students in the halls, in the given order. Papers are taken two at a time (A and B): the first two papers first;
 * when one of them runs out, the next paper takes its place, so the pair pattern never breaks. The pattern says how the two papers share the seats, a bench being two consecutive seats of a hall:
 * A,B → A,B puts A then B on every bench; A,B → B,A flips the order on every other bench; A,A → B,B gives whole
 * benches to one paper and alternates benches. FIT has no pattern: students simply fill the seats in order.
 * When the last paper is left with nothing to pair with (or there is only one paper), its students keep their own side
 * and the other side's seats stay empty, so the pattern holds. The same input always gives the same plan.
 */
export function generateSeating(input: {
  paperOrder: readonly string[];
  students: readonly SeatStudent[];
  halls: readonly SeatHall[];
  pattern: SeatingPattern;
  arrangement: SeatingArrangement;
}): SeatingResult {
  const seatsOf = input.halls.map((h) => {
    const grid = seatGrid(h);
    const where = new Map<number, { row: number; column: number }>();
    grid.forEach((cells, r) => cells.forEach((n, c) => n !== null && where.set(n, { row: r + 1, column: c + 1 })));
    return { hall: h, numbers: allocatableSeats(h), where };
  });
  const byPaper = new Map<string, SeatStudent[]>();
  for (const key of input.paperOrder) byPaper.set(key, orderStudents(input.students.filter((s) => s.paperKey === key), input.arrangement));
  // Students of papers missing from the order go last, in the order the papers first appear.
  for (const s of input.students) if (!byPaper.has(s.paperKey)) byPaper.set(s.paperKey, orderStudents(input.students.filter((x) => x.paperKey === s.paperKey), input.arrangement));
  const papers = [...byPaper.values()];

  const allotments: SeatAllotment[] = [];
  const used = new Map<number, number>();
  const cursor: Cursor = { hall: 0, seat: 0 };
  const seated = new Set<number>();

  /** Moves the cursor past full halls; false when no hall has a seat left. */
  const settle = (): boolean => {
    while (cursor.hall < seatsOf.length && cursor.seat >= (seatsOf[cursor.hall]?.numbers.length ?? 0)) {
      cursor.hall++;
      cursor.seat = 0;
    }
    return cursor.hall < seatsOf.length;
  };
  /** Leaves the seat under the cursor empty. */
  const skip = (): boolean => {
    if (!settle()) return false;
    cursor.seat++;
    return true;
  };
  const place = (student: SeatStudent): boolean => {
    settle();
    const current = seatsOf[cursor.hall];
    if (!current) return false;
    const seatNo = current.numbers[cursor.seat] as number;
    const at = current.where.get(seatNo);
    if (!at) return false;
    allotments.push({ hallId: current.hall.id, row: at.row, column: at.column, seatNo, studentId: student.studentId, paperKey: student.paperKey });
    used.set(current.hall.id, (used.get(current.hall.id) ?? 0) + 1);
    seated.add(student.studentId);
    cursor.seat++;
    return true;
  };

  if (input.pattern === 'FIT') {
    for (const paper of papers) for (const s of paper) place(s);
  } else {
    // Two papers are on the benches at a time (A and B). When one runs out, the next paper in the order takes its place,
    // so the pattern carries on. Once no paper is left to pair with, the empty side's seats are left empty, so students
    // of the same paper never sit next to each other.
    let nextPaper = 0;
    const load = () => [...(papers[nextPaper++] ?? [])];
    let a = load();
    let b = load();
    let bench = 0;
    let first = true;
    while (a.length + b.length > 0) {
      if (a.length === 0 && nextPaper < papers.length) a = load();
      if (b.length === 0 && nextPaper < papers.length) b = load();
      if (!settle()) break;
      // The seat's position on its bench: 0 for the first seat, 1 for the second.
      const position = cursor.seat % 2;
      if (!first && position === 0) bench++;
      first = false;
      const wantsA =
        input.pattern === 'AB_AB' ? position === 0 : input.pattern === 'AB_BA' ? (bench % 2 === 0) === (position === 0) : bench % 2 === 0;
      const queue = wantsA ? a : b;
      if (queue.length === 0) {
        if (!skip()) break;
        continue;
      }
      if (!place(queue.shift() as SeatStudent)) break;
    }
  }

  const unseated = papers.flat().filter((s) => !seated.has(s.studentId));
  const halls: HallUse[] = seatsOf.map((h) => ({ hallId: h.hall.id, capacity: h.numbers.length, used: used.get(h.hall.id) ?? 0, unused: h.numbers.length - (used.get(h.hall.id) ?? 0) }));
  return { allotments, halls, required: input.students.length, available: halls.reduce((n, h) => n + h.capacity, 0), unseated };
}

/** How many seats differ between two plans: students seated in a different place, or seated in one and not the other. */
export function movedSeats(before: readonly SeatAllotment[], after: readonly SeatAllotment[]): Set<number> {
  const was = new Map(before.map((a) => [a.studentId, `${a.hallId}:${a.row}:${a.column}`]));
  const moved = new Set<number>();
  for (const a of after) if (was.get(a.studentId) !== `${a.hallId}:${a.row}:${a.column}`) moved.add(a.studentId);
  return moved;
}

/* ---------- screens and saving ---------- */

export interface SeatingDate {
  /** yyyy-mm-dd */
  date: string;
  session: ExamSession;
}

export interface SavedSeatingPlan {
  id: number;
  pattern: SeatingPattern;
  arrangement: SeatingArrangement;
  hallOrder: HallFillOrder;
  paperOrder: string[];
  hallIds: number[];
  allotments: SeatAllotment[];
  lockedAt: string | null;
}

export interface SeatingSource {
  papers: SeatPaper[];
  students: SeatStudent[];
  /** Students who write more than one paper in the session; they are seated once, with the first. */
  clashes: number;
  plan: SavedSeatingPlan | null;
}

export interface SeatingScreen {
  cycles: CycleOption[];
  tests: InternalTestRecord[];
  halls: SeatHall[];
  cycleId: number | null;
  dates: SeatingDate[];
}

export interface SeatingQuery {
  cycleId: number;
  kind: SeatingKind;
  testId: number | null;
  date: string;
  session: ExamSession;
}

export const seatingSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    kind: z.enum(['END_SEMESTER', 'INTERNAL_TEST']),
    testId: z.number().int().positive().nullable(),
    date: z.string().refine(isRealIsoDate, { error: 'Choose the exam date' }),
    session: z.enum(['FORENOON', 'AFTERNOON'], { error: 'Choose the session' }),
    pattern: z.enum(['FIT', 'AB_AB', 'AB_BA', 'AA_BB']),
    arrangement: z.enum(['NONE', 'BRANCH', 'SECTION', 'GENDER']),
    hallOrder: z.enum(['AS_SELECTED', 'NAME', 'CAPACITY']),
    paperOrder: z.array(z.string().min(1).max(40)).max(500),
    hallIds: z.array(z.number().int().positive()).min(1, { error: 'Choose at least one hall' }).max(200),
    allotments: z
      .array(
        z.object({
          hallId: z.number().int().positive(),
          row: z.number().int().min(1).max(50),
          column: z.number().int().min(1).max(50),
          seatNo: z.number().int().min(1).max(2500),
          studentId: z.number().int().positive(),
          paperKey: z.string().min(1).max(40),
        }),
      )
      .min(1, { error: 'There is nothing to save' })
      .max(20000),
  })
  .superRefine((v, ctx) => {
    const students = new Set<number>();
    const seats = new Set<string>();
    v.allotments.forEach((a, i) => {
      if (students.has(a.studentId)) ctx.addIssue({ code: 'custom', path: ['allotments', i], message: 'A student is seated twice' });
      const seat = `${a.hallId}:${a.row}:${a.column}`;
      if (seats.has(seat)) ctx.addIssue({ code: 'custom', path: ['allotments', i], message: 'Two students share a seat' });
      students.add(a.studentId);
      seats.add(seat);
      if (!v.hallIds.includes(a.hallId)) ctx.addIssue({ code: 'custom', path: ['allotments', i], message: 'A student is seated in a hall that is not in the plan' });
    });
  });
export type SeatingSaveInput = z.infer<typeof seatingSaveSchema>;
