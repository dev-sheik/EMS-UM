import type { ExamSession } from './exam-schedule.js';

/**
 * The timetable scheduler: given what is to be placed and what is already fixed, it picks a date and session for each
 * paper. It is a pure function (no database, no clock), so the same input always gives the same timetable, and it always
 * ends: a paper that finds no place within the horizon is reported, never forced.
 *
 * Hard rules, never broken by a placement:
 *  1. A paper is one or more subjects that share a question paper code (the common subjects: mathematics, English,
 *     Tamil). All of them get one date and session, in every department.
 *  2. A paper with regular students is held in the forenoon; one with only arrear (or improvement) students in the afternoon.
 *  3. Dates are working days (not Sundays or full-day holidays), on or after the start date of every department the paper
 *     belongs to.
 *  4. A student never has two papers in one session.
 *  5. A student never has a regular paper and an arrear paper on the same date.
 *  6. Papers already fixed (dated earlier and not being scheduled again) are never moved.
 * Soft limits, set on the screen:
 *  7. At least `gapDays` free days between two papers a student takes as regular.
 *  8. At most `seatsPerSession` students in one date and session.
 */

export type StudentKind = 'REGULAR' | 'ARREAR';

export interface SchedulerPaper {
  /** What identifies the paper: its question paper code, or "subject:<id>" when it has none. */
  key: string;
  subjectIds: number[];
  branchIds: number[];
  /** The lowest semester number among its subjects, for the order they are scheduled in. */
  semesterNo: number;
  /** The lowest serial number among its subjects: a class writes its papers in syllabus order. */
  serialNo?: number;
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
  /** Free days a student gets between two regular papers (0: papers on consecutive days are fine). */
  gapDays?: number;
  /** The most students one date and session can seat; null or absent for no limit. */
  seatsPerSession?: number | null;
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
  /** Rule breaks among the papers that were already fixed: the scheduler does not move them, but the screen should say. */
  fixedConflicts: TimetableConflict[];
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

/** How two papers constrain each other through the students they share. */
interface Link {
  /** For some shared student one paper is regular and the other arrear: never on the same date. */
  mixed: boolean;
  /** For some shared student both papers are regular: kept `gapDays` apart. */
  bothRegular: boolean;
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
  const link = (a: string, b: string, mixed: boolean, bothRegular: boolean) => {
    const row = result.get(a) ?? new Map<string, Link>();
    const old = row.get(b);
    row.set(b, { mixed: (old?.mixed ?? false) || mixed, bothRegular: (old?.bothRegular ?? false) || bothRegular });
    result.set(a, row);
  };
  for (const list of byStudent.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.key === b.key) continue;
        const mixed = a.kind !== b.kind;
        const bothRegular = a.kind === 'REGULAR' && b.kind === 'REGULAR';
        link(a.key, b.key, mixed, bothRegular);
        link(b.key, a.key, mixed, bothRegular);
      }
    }
  }
  return result;
}

export function scheduleTimetable(input: SchedulerInput): SchedulerResult {
  const horizon = input.horizonDays ?? 400;
  const gap = Math.max(0, Math.floor(input.gapDays ?? 0));
  const seats = input.seatsPerSession ?? null;
  const linked = links(input.papers);

  const at = new Map<string, { date: string; session: ExamSession; time: number }>();
  const seated = new Map<string, number>();
  const put = (p: SchedulerPaper, date: string, session: ExamSession) => {
    at.set(p.key, { date, session, time: toTime(date) });
    const slot = `${date}|${session}`;
    seated.set(slot, (seated.get(slot) ?? 0) + p.students.size);
  };
  const fixed = input.papers.filter((p) => p.fixed !== null && !input.targets.has(p.key));
  for (const p of fixed) put(p, p.fixed!.date, p.fixed!.session);

  /** Why a date and session do not suit the paper, or null when they do. */
  const blocked = (p: SchedulerPaper, date: string, session: ExamSession): 'students' | 'seats' | null => {
    const time = toTime(date);
    for (const [otherKey, link] of linked.get(p.key) ?? []) {
      const other = at.get(otherKey);
      if (!other) continue;
      if (other.date === date && (link.mixed || other.session === session)) return 'students';
      if (gap > 0 && link.bothRegular && Math.abs(other.time - time) <= gap * DAY) return 'students';
    }
    if (seats !== null && (seated.get(`${date}|${session}`) ?? 0) + p.students.size > seats) return 'seats';
    return null;
  };

  const todo = input.papers.filter((p) => input.targets.has(p.key));
  const sessionOf = new Map(todo.map((p) => [p.key, paperSession(p)]));
  // Regular (forenoon) papers first, so each class gets its run of days from the start date; arrears then fill the
  // afternoons around them. Within each, common papers first (they have the most to satisfy), then semesters in the
  // order the settings give, then each class's papers in syllabus order, then the larger papers.
  todo.sort((a, b) => {
    const sa = sessionOf.get(a.key)!;
    const sb = sessionOf.get(b.key)!;
    if (sa !== sb) return sa === 'FORENOON' ? -1 : 1;
    if (a.branchIds.length !== b.branchIds.length) return b.branchIds.length - a.branchIds.length;
    const order = sa === 'FORENOON' ? input.forenoonOrder : input.afternoonOrder;
    if (a.semesterNo !== b.semesterNo) return order === 'DESC' ? b.semesterNo - a.semesterNo : a.semesterNo - b.semesterNo;
    if ((a.serialNo ?? 0) !== (b.serialNo ?? 0)) return (a.serialNo ?? 0) - (b.serialNo ?? 0);
    if (a.students.size !== b.students.size) return b.students.size - a.students.size;
    return a.key.localeCompare(b.key);
  });

  const placements: SchedulerPlacement[] = [];
  const unplaced: SchedulerResult['unplaced'] = [];
  for (const p of todo) {
    const starts = p.branchIds.map((b) => input.startDates.get(b));
    if (starts.length === 0 || starts.some((s) => s === undefined)) {
      unplaced.push({ key: p.key, reason: 'The start date of its department is not set' });
      continue;
    }
    if (seats !== null && p.students.size > seats) {
      unplaced.push({ key: p.key, reason: `It has ${p.students.size} students, more than the ${seats} seats of a session` });
      continue;
    }
    const first = Math.max(...starts.map((s) => toTime(s as string)));
    const session = sessionOf.get(p.key)!;
    let placed = false;
    let lastReason: 'students' | 'seats' | null = null;
    for (let t = first; t <= first + horizon * DAY; t += DAY) {
      const date = toIso(t);
      if (isSunday(t) || input.holidays.has(date)) continue;
      const why = blocked(p, date, session);
      if (why !== null) {
        lastReason = why;
        continue;
      }
      put(p, date, session);
      placements.push({ key: p.key, date, session });
      placed = true;
      break;
    }
    if (!placed) {
      unplaced.push({
        key: p.key,
        reason: lastReason === 'seats' ? `Every session in ${horizon} days is full` : `No day in ${horizon} days is free for all its students`,
      });
    }
  }

  const fixedConflicts = timetableConflicts(fixed.map((p) => ({ key: p.key, students: p.students, slot: p.fixed })));
  return { placements, unplaced, fixedConflicts };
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
 * The papers that break rules 4 and 5 in a timetable: students with two papers in one session, or with a regular and
 * an arrear paper on the same date. Only papers that have a date and session are looked at.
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
