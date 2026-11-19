import type { ExamSession } from './exam-schedule.js';

/**
 * The timetable scheduler: given what is to be placed and what is already fixed, it picks a date and session for each
 * paper. It is a pure function (no database, no clock) so the same input always gives the same timetable.
 *
 * The rules, in the order they are applied:
 *  1. A paper is one or more subjects that share a question paper code (the common subjects: mathematics, English, Tamil).
 *     All of them get the same date and session.
 *  2. A paper with regular students is held in the forenoon; one with only arrear students in the afternoon.
 *  3. A branch has one paper in a session on a date. A common paper takes that place in every branch it belongs to.
 *  4. Dates are the working days (not Sundays or holidays) from the branch's start date. A common paper starts from the
 *     latest start date of its branches.
 *  5. A student never has two papers in one session, and never a regular and an arrear paper on the same date.
 *  6. Papers already fixed (dated by an earlier run or another branch) are never moved.
 */

export type StudentKind = 'REGULAR' | 'ARREAR';

export interface SchedulerPaper {
  /** What identifies the paper: its question paper code, or "subject:<id>" when it has none. */
  key: string;
  subjectIds: number[];
  branchIds: number[];
  /** The lowest semester number among its subjects, for the order they are scheduled in. */
  semesterNo: number;
  /** Students taking it, with how each takes it (regular, or arrear / improvement). */
  students: Map<number, StudentKind>;
  /** Set when the paper already has a date and session. */
  fixed: { date: string; session: ExamSession } | null;
}

export interface SchedulerInput {
  papers: SchedulerPaper[];
  /** Keys of the papers to place. Papers not listed here keep their date and take part only as constraints. */
  targets: Set<string>;
  /** The first date of each branch's examinations, yyyy-mm-dd. */
  startDates: Map<number, string>;
  /** Dates nothing can be held on (full-day holidays). Sundays are always skipped. */
  holidays: Set<string>;
  /** Highest semester first for the forenoon (regular) and the afternoon (arrear) papers. */
  forenoonOrder: 'ASC' | 'DESC';
  afternoonOrder: 'ASC' | 'DESC';
  /** How many days after a start date to look for a free place before giving up. */
  horizonDays?: number;
}

export interface SchedulerPlacement {
  key: string;
  date: string;
  session: ExamSession;
}

export interface SchedulerResult {
  placements: SchedulerPlacement[];
  unplaced: { key: string; reason: string }[];
}

const DAY = 86_400_000;
const toTime = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);
const isSunday = (t: number) => new Date(t).getUTCDay() === 0;

/** The session a paper belongs in: forenoon when any regular student takes it, otherwise afternoon. */
export const paperSession = (p: Pick<SchedulerPaper, 'students'>): ExamSession => {
  for (const kind of p.students.values()) if (kind === 'REGULAR') return 'FORENOON';
  return 'AFTERNOON';
};

/** How two papers constrain each other: they share students, and for some of them one paper is regular and the other arrear. */
interface Link {
  mixed: boolean;
}

/** For every paper, the papers it shares students with. */
function links(papers: SchedulerPaper[]): Map<string, Map<string, Link>> {
  const byStudent = new Map<number, { key: string; kind: StudentKind }[]>();
  for (const p of papers) {
    for (const [studentId, kind] of p.students) {
      const list = byStudent.get(studentId) ?? [];
      list.push({ key: p.key, kind });
      byStudent.set(studentId, list);
    }
  }
  const result = new Map<string, Map<string, Link>>();
  const link = (a: string, b: string, mixed: boolean) => {
    const row = result.get(a) ?? new Map<string, Link>();
    const old = row.get(b);
    row.set(b, { mixed: (old?.mixed ?? false) || mixed });
    result.set(a, row);
  };
  for (const list of byStudent.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.key === b.key) continue;
        const mixed = a.kind !== b.kind;
        link(a.key, b.key, mixed);
        link(b.key, a.key, mixed);
      }
    }
  }
  return result;
}

const slotKey = (branchId: number, date: string, session: ExamSession) => `${branchId}|${date}|${session}`;

export function scheduleTimetable(input: SchedulerInput): SchedulerResult {
  const horizon = input.horizonDays ?? 400;
  const linked = links(input.papers);

  const at = new Map<string, { date: string; session: ExamSession }>();
  const occupied = new Set<string>();
  const put = (p: SchedulerPaper, date: string, session: ExamSession) => {
    at.set(p.key, { date, session });
    for (const b of p.branchIds) occupied.add(slotKey(b, date, session));
  };
  for (const p of input.papers) if (p.fixed) put(p, p.fixed.date, p.fixed.session);

  /** A date and session are free for the paper: a place in each branch, and no student in trouble. */
  const fits = (p: SchedulerPaper, date: string, session: ExamSession): boolean => {
    for (const b of p.branchIds) if (occupied.has(slotKey(b, date, session))) return false;
    for (const [otherKey, link] of linked.get(p.key) ?? []) {
      const other = at.get(otherKey);
      if (!other || other.date !== date) continue;
      if (link.mixed || other.session === session) return false;
    }
    return true;
  };

  const todo = input.papers.filter((p) => input.targets.has(p.key) && !p.fixed);
  const sessionOf = new Map(todo.map((p) => [p.key, paperSession(p)]));
  // Common papers first (they have the most to satisfy), then by semester in the order the settings give.
  todo.sort((a, b) => {
    if (a.branchIds.length !== b.branchIds.length) return b.branchIds.length - a.branchIds.length;
    const sa = sessionOf.get(a.key)!;
    const sb = sessionOf.get(b.key)!;
    if (sa !== sb) return sa === 'FORENOON' ? -1 : 1;
    const order = sa === 'FORENOON' ? input.forenoonOrder : input.afternoonOrder;
    if (a.semesterNo !== b.semesterNo) return order === 'DESC' ? b.semesterNo - a.semesterNo : a.semesterNo - b.semesterNo;
    return a.key.localeCompare(b.key);
  });

  const placements: SchedulerPlacement[] = [];
  const unplaced: SchedulerResult['unplaced'] = [];
  for (const p of todo) {
    const starts = p.branchIds.map((b) => input.startDates.get(b));
    if (starts.some((s) => s === undefined)) {
      unplaced.push({ key: p.key, reason: 'The start date of its department is not set' });
      continue;
    }
    const first = Math.max(...starts.map((s) => toTime(s as string)));
    const session = sessionOf.get(p.key)!;
    let placed = false;
    for (let t = first; t <= first + horizon * DAY; t += DAY) {
      const date = toIso(t);
      if (isSunday(t) || input.holidays.has(date)) continue;
      if (!fits(p, date, session)) continue;
      put(p, date, session);
      placements.push({ key: p.key, date, session });
      placed = true;
      break;
    }
    if (!placed) unplaced.push({ key: p.key, reason: `No free day in ${horizon} days from the start date` });
  }
  return { placements, unplaced };
}

export interface TimetableConflict {
  /** The two papers' keys. */
  a: string;
  b: string;
  date: string;
  /** Why they cannot be on the same date. */
  reason: 'SAME_SESSION' | 'REGULAR_AND_ARREAR';
  /** How many students it affects. */
  students: number;
}

/**
 * The papers that break rule 5 in a timetable: students with two papers in one session, or with a regular and an
 * arrear paper on the same date. Only papers that have a date and session are looked at.
 */
export function timetableConflicts(papers: (Pick<SchedulerPaper, 'key' | 'students'> & { slot: { date: string; session: ExamSession } | null })[]): TimetableConflict[] {
  const dated = papers.filter((p) => p.slot !== null);
  const slot = new Map(dated.map((p) => [p.key, p.slot as { date: string; session: ExamSession }]));
  const byStudent = new Map<number, { key: string; kind: StudentKind }[]>();
  for (const p of dated) {
    for (const [studentId, kind] of p.students) {
      const list = byStudent.get(studentId) ?? [];
      list.push({ key: p.key, kind });
      byStudent.set(studentId, list);
    }
  }
  const found = new Map<string, TimetableConflict>();
  for (const list of byStudent.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.key === b.key) continue;
        const sa = slot.get(a.key)!;
        const sb = slot.get(b.key)!;
        if (sa.date !== sb.date) continue;
        const reason = sa.session === sb.session ? 'SAME_SESSION' : a.kind !== b.kind ? 'REGULAR_AND_ARREAR' : null;
        if (reason === null) continue;
        const [x, y] = a.key < b.key ? [a.key, b.key] : [b.key, a.key];
        const id = `${x}|${y}|${reason}`;
        const old = found.get(id);
        if (old) old.students += 1;
        else found.set(id, { a: x, b: y, date: sa.date, reason, students: 1 });
      }
    }
  }
  return [...found.values()].sort((p, q) => p.date.localeCompare(q.date) || q.students - p.students);
}
