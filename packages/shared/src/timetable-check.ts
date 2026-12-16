import { paperKey, type ExamSession, type ScheduleRow } from './exam-schedule.js';
import type { StudentKind } from './exam-scheduler.js';

/** A student of the cycle's nominal rolls, for the timetable check. */
export interface ScheduleStudent {
  id: number;
  name: string;
  registerNo: string;
  branchId: number;
  batchYear: number;
  /** The semester the student is in for this cycle. */
  semesterNo: number;
}

/** Who writes what in a cycle: every student of the nominal rolls and each paper registration. */
export interface ScheduleRegistrations {
  cycleId: number;
  students: ScheduleStudent[];
  /** [student id, subject id, kind]: R regular, A arrear, I improvement. Kept as tuples to keep the response small. */
  regs: [number, number, 'R' | 'A' | 'I'][];
}

/** The subject categories that are written examinations, and so belong in the timetable. */
export const WRITTEN_CATEGORIES = ['THEORY', 'THEORY_CUM_PRACTICAL'] as const;
export const isWrittenCategory = (category: string): boolean => (WRITTEN_CATEGORIES as readonly string[]).includes(category);

/** Subjects of this category are never fetched for timetable creation (end semester or internal test): internships have no timetabled paper. */
export const TIMETABLE_EXCLUDED_CATEGORY = 'INTERNSHIP' as const;

/** One paper as the check sees it: the subjects sharing a question paper code, with where it is in the timetable. */
export interface CheckPaper {
  key: string;
  qpCode: string;
  codes: string[];
  name: string;
  subjectIds: number[];
  branchIds: number[];
  semesterNo: number;
  date: string;
  session: ExamSession | null;
  /** Students taking it as regular, and as arrear or improvement. */
  regular: number;
  arrear: number;
  written: boolean;
}

export interface StudentPaper {
  key: string;
  kind: StudentKind;
}

/** A student whose timetable breaks a rule on a date. */
export interface CheckIssue {
  studentId: number;
  date: string;
  reason: 'SAME_SESSION' | 'REGULAR_AND_ARREAR';
  papers: [StudentPaper, StudentPaper];
}

export interface CheckDay {
  date: string;
  forenoon: CheckPaper[];
  afternoon: CheckPaper[];
  issues: CheckIssue[];
  /** Students writing on this date. */
  students: number;
  /** Students writing two papers on this date without breaking a rule (two arrears, forenoon and afternoon). */
  doubles: number;
}

export interface TimetableCheck {
  papers: Map<string, CheckPaper>;
  days: CheckDay[];
  /** Papers with registered students that have no date or session yet. */
  undated: CheckPaper[];
  issues: CheckIssue[];
  /** Every student's papers, regular taking precedence when a student has a paper both ways. */
  byStudent: Map<number, StudentPaper[]>;
  studentsWithIssues: Set<number>;
}

export const rowPaperKey = (r: Pick<ScheduleRow, 'qpCode' | 'subjectId'>): string => {
  const key = paperKey(r.qpCode);
  return key === '' ? `subject:${r.subjectId}` : `qp:${key}`;
};

/**
 * Checks a timetable (saved or not) against every student's registrations: no two papers in one session, and no regular
 * and arrear paper on the same date. It also lays the timetable out by day for the calendar view.
 */
export function checkTimetable(rows: ScheduleRow[], data: ScheduleRegistrations | undefined): TimetableCheck {
  const papers = new Map<string, CheckPaper>();
  const keyOfSubject = new Map<number, string>();
  for (const r of rows) {
    const key = rowPaperKey(r);
    keyOfSubject.set(r.subjectId, key);
    const p = papers.get(key) ?? {
      key,
      qpCode: r.qpCode.trim(),
      codes: [],
      name: r.name,
      subjectIds: [],
      branchIds: [],
      semesterNo: r.semesterNo,
      date: '',
      session: null,
      regular: 0,
      arrear: 0,
      written: false,
    };
    p.codes.push(r.code);
    p.subjectIds.push(r.subjectId);
    if (!p.branchIds.includes(r.branchId)) p.branchIds.push(r.branchId);
    p.semesterNo = Math.min(p.semesterNo, r.semesterNo);
    p.written = p.written || isWrittenCategory(r.category);
    if (p.date === '' && r.examDate !== '' && r.session !== null) {
      p.date = r.examDate;
      p.session = r.session;
    }
    papers.set(key, p);
  }

  const byStudent = new Map<number, StudentPaper[]>();
  for (const [studentId, subjectId, k] of data?.regs ?? []) {
    const key = keyOfSubject.get(subjectId);
    if (key === undefined) continue;
    const kind: StudentKind = k === 'R' ? 'REGULAR' : 'ARREAR';
    const list = byStudent.get(studentId) ?? [];
    const old = list.find((x) => x.key === key);
    if (!old) list.push({ key, kind });
    else if (kind === 'REGULAR') old.kind = 'REGULAR';
    byStudent.set(studentId, list);
  }
  for (const list of byStudent.values()) {
    for (const x of list) {
      const p = papers.get(x.key)!;
      if (x.kind === 'REGULAR') p.regular += 1;
      else p.arrear += 1;
    }
  }

  const days = new Map<string, CheckDay>();
  const dayOf = (date: string) => {
    const d = days.get(date) ?? { date, forenoon: [], afternoon: [], issues: [], students: 0, doubles: 0 };
    days.set(date, d);
    return d;
  };
  const undated: CheckPaper[] = [];
  for (const p of papers.values()) {
    if (p.regular + p.arrear === 0) continue;
    if (p.date === '' || p.session === null) {
      undated.push(p);
      continue;
    }
    (p.session === 'FORENOON' ? dayOf(p.date).forenoon : dayOf(p.date).afternoon).push(p);
  }

  const issues: CheckIssue[] = [];
  const studentsWithIssues = new Set<number>();
  for (const [studentId, list] of byStudent) {
    const onDate = new Map<string, StudentPaper[]>();
    for (const x of list) {
      const p = papers.get(x.key)!;
      if (p.date === '' || p.session === null) continue;
      onDate.set(p.date, [...(onDate.get(p.date) ?? []), x]);
    }
    for (const [date, mine] of onDate) {
      const day = dayOf(date);
      day.students += 1;
      let broken = false;
      for (let i = 0; i < mine.length; i++) {
        for (let j = i + 1; j < mine.length; j++) {
          const a = mine[i]!;
          const b = mine[j]!;
          const sameSession = papers.get(a.key)!.session === papers.get(b.key)!.session;
          const reason = sameSession ? 'SAME_SESSION' : a.kind !== b.kind ? 'REGULAR_AND_ARREAR' : null;
          if (reason === null) continue;
          const issue: CheckIssue = { studentId, date, reason, papers: [a, b] };
          issues.push(issue);
          day.issues.push(issue);
          studentsWithIssues.add(studentId);
          broken = true;
        }
      }
      if (!broken && mine.length > 1) day.doubles += 1;
    }
  }

  const byName = (a: CheckPaper, b: CheckPaper) => a.semesterNo - b.semesterNo || a.codes[0]!.localeCompare(b.codes[0]!);
  const sortedDays = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const d of sortedDays) {
    d.forenoon.sort(byName);
    d.afternoon.sort(byName);
  }
  issues.sort((a, b) => a.date.localeCompare(b.date) || a.studentId - b.studentId);
  return { papers, days: sortedDays, undated: undated.sort(byName), issues, byStudent, studentsWithIssues };
}
