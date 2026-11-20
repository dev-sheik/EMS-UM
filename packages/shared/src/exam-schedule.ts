import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption, SubjectCategory } from './subjects.js';

export const EXAM_SESSIONS = [
  { value: 'FORENOON', label: 'FN' },
  { value: 'AFTERNOON', label: 'AN' },
] as const;
export type ExamSession = (typeof EXAM_SESSIONS)[number]['value'];

/** One subject of an exam cycle with who has registered for it and its question paper code, date and session. */
export interface ScheduleRow {
  subjectId: number;
  code: string;
  name: string;
  semesterNo: number;
  /** Theory, practical and so on: only written papers (theory, theory cum practical) are scheduled automatically. */
  category: SubjectCategory;
  /** The academic year the subject was offered. */
  subjectYear: number;
  branchId: number;
  branch: string;
  /** The department's code, shown as the course (for example 104). */
  branchCode: string;
  /** Students registered as regular for it in this cycle. */
  regular: number;
  /** Students registered as arrear or improvement. */
  arrear: number;
  /** Students of the branch who are in this subject's semester in this cycle, registered or not. */
  eligible: number;
  /** The batches those students belong to, oldest first. */
  batches: number[];
  /** The same counts for each batch, so a screen filtered to one batch shows that batch's students only. */
  byBatch: { batchYear: number; regular: number; arrear: number; eligible: number }[];
  qpCode: string;
  /** yyyy-mm-dd, or empty */
  examDate: string;
  session: ExamSession | null;
}

export interface ScheduleHoliday {
  date: string;
  nature: string;
  isFullDay: boolean;
}

/** A student who has two different papers in the same session. */
export interface ScheduleClash {
  studentId: number;
  name: string;
  registerNo: string;
  date: string;
  session: ExamSession;
  subjects: string[];
}

export interface ScheduleData {
  cycleId: number | null;
  rows: ScheduleRow[];
  /** Holidays from the start of the cycle's year to the end of the next one, to warn about exam dates that fall on one. */
  holidays: ScheduleHoliday[];
  /** Up to 100 clashes; `clashTotal` is how many there are in all. */
  clashes: ScheduleClash[];
  clashTotal: number;
  /** The date each branch's examinations of the cycle start. */
  starts: { branchId: number; date: string }[];
}

export interface ScheduleScreen extends ScheduleData {
  cycles: CycleOption[];
  branches: BranchOption[];
}

export const scheduleSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    entries: z
      .array(
        z.object({
          subjectId: z.number().int().positive(),
          qpCode: z.string().trim().max(30, { error: 'A question paper code can be up to 30 characters' }),
          examDate: z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real exam date' })]),
          session: z.enum(['FORENOON', 'AFTERNOON']).nullable(),
        }),
      )
      .max(5000, { error: 'Up to 5000 subjects can be saved at once' }),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<number>();
    v.entries.forEach((e, i) => {
      if (seen.has(e.subjectId)) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'A subject is listed twice' });
      seen.add(e.subjectId);
    });
  });
export type ScheduleSaveInput = z.infer<typeof scheduleSaveSchema>;

export type ScheduleKindFilter = 'BOTH' | 'REGULAR' | 'ARREAR';
export type ScheduleRegistrationFilter = 'BOTH' | 'REGISTERED' | 'UNREGISTERED';

export interface ScheduleFilter {
  branchId: number | null;
  batchYear: number | null;
  kind: ScheduleKindFilter;
  registration: ScheduleRegistrationFilter;
}

/**
 * The rows a screen shows for its filters. A batch filter keeps only subjects that students of that batch registered
 * for; a regular or arrear filter keeps only subjects with students of that kind; Unregistered keeps subjects nobody registered for.
 */
export function filterScheduleRows(rows: ScheduleRow[], f: ScheduleFilter): ScheduleRow[] {
  const scoped = f.batchYear === null ? rows : rows.map((r) => {
    const mine = r.byBatch.find((b) => b.batchYear === f.batchYear);
    return { ...r, regular: mine?.regular ?? 0, arrear: mine?.arrear ?? 0 };
  });
  return scoped.filter((r) => {
    const registered = r.regular + r.arrear > 0;
    if (f.branchId !== null && r.branchId !== f.branchId) return false;
    if (f.batchYear !== null && !r.batches.includes(f.batchYear)) return false;
    if (f.kind === 'REGULAR' && r.regular === 0) return false;
    if (f.kind === 'ARREAR' && r.arrear === 0) return false;
    if (f.registration === 'REGISTERED' && !registered) return false;
    if (f.registration === 'UNREGISTERED' && registered) return false;
    return true;
  });
}

/** One line of the Question Paper Codes screen: a subject as one batch of one department writes it. */
export interface QpCodeLine {
  key: string;
  row: ScheduleRow;
  /** The batch of the students registered, or null for a subject nobody has registered for. */
  batchYear: number | null;
  /** Regular for the batch writing it this semester, arrear (or improvement) for an older batch. */
  kind: 'REGULAR' | 'ARREAR' | null;
  /** Students of the batch registered for it in the nominal roll, and how many it could be (the "units"). */
  registered: number;
  eligible: number;
}

/**
 * The Question Paper Codes screen lists every subject once per batch registered for it in each department, as the
 * legacy screen does: the current batch writes it as regular, older batches as arrear (often under another regulation,
 * so another subject code). Sorted by subject name, then course, then the newest batch first.
 */
export function qpCodeLines(rows: ScheduleRow[], f: Pick<ScheduleFilter, 'branchId' | 'kind' | 'registration'>): QpCodeLine[] {
  const lines: QpCodeLine[] = [];
  for (const row of rows) {
    if (f.branchId !== null && row.branchId !== f.branchId) continue;
    if (row.byBatch.length === 0) {
      if (f.registration === 'REGISTERED' || f.kind === 'ARREAR') continue;
      lines.push({ key: `${row.subjectId}:-`, row, batchYear: null, kind: null, registered: 0, eligible: row.eligible });
      continue;
    }
    if (f.registration === 'UNREGISTERED') continue;
    for (const b of row.byBatch) {
      if (f.kind === 'REGULAR' && b.regular === 0) continue;
      if (f.kind === 'ARREAR' && b.arrear === 0) continue;
      lines.push({ key: `${row.subjectId}:${b.batchYear}`, row, batchYear: b.batchYear, kind: b.regular > 0 ? 'REGULAR' : 'ARREAR', registered: b.regular + b.arrear, eligible: b.eligible });
    }
  }
  return lines.sort(
    (a, b) =>
      a.row.name.localeCompare(b.row.name) ||
      a.row.branchCode.localeCompare(b.row.branchCode, undefined, { numeric: true }) ||
      (b.batchYear ?? 0) - (a.batchYear ?? 0) ||
      a.row.code.localeCompare(b.row.code),
  );
}

/**
 * Question paper codes that break "one code for one subject code" among the rows on screen: the code, and the subject
 * codes it is typed against.
 */
export function qpCodeOwners(rows: Pick<ScheduleRow, 'code' | 'qpCode'>[]): Map<string, string[]> {
  const owners = new Map<string, Set<string>>();
  for (const r of rows) {
    const key = paperKey(r.qpCode);
    if (key === '') continue;
    owners.set(key, new Set([...(owners.get(key) ?? []), r.code]));
  }
  return new Map([...owners].filter(([, codes]) => codes.size > 1).map(([key, codes]) => [key, [...codes].sort()]));
}

export interface AbstractLine {
  date: string;
  session: ExamSession;
  /** Different papers in that session (subjects that share a question paper code count once). */
  papers: number;
  /** Student registrations for the papers of that session. */
  students: number;
}

/** A summary of the timetable: how many papers and students are in each date and session. */
export function scheduleAbstract(rows: ScheduleRow[]): AbstractLine[] {
  const slots = new Map<string, { date: string; session: ExamSession; papers: Set<string>; students: number }>();
  for (const r of rows) {
    if (r.examDate === '' || r.session === null) continue;
    const key = `${r.examDate}|${r.session}`;
    const slot = slots.get(key) ?? { date: r.examDate, session: r.session, papers: new Set<string>(), students: 0 };
    slot.papers.add(paperKey(r.qpCode) || `subject:${r.subjectId}`);
    slot.students += r.regular + r.arrear;
    slots.set(key, slot);
  }
  return [...slots.values()]
    .sort((a, b) => a.date.localeCompare(b.date) || a.session.localeCompare(b.session))
    .map((s) => ({ date: s.date, session: s.session, papers: s.papers.size, students: s.students }));
}

/** The question paper code of rows that share one paper is compared without regard to capitals or surrounding spaces. */
export const paperKey = (qpCode: string): string => qpCode.trim().toLowerCase();

/**
 * Subjects with the same question paper code are one paper, so they must have the same date and session.
 * Returns the codes that break this, with the subjects involved.
 */
export function paperMismatches(
  rows: { qpCode: string; examDate: string; session: ExamSession | null; code: string }[],
): { qpCode: string; subjects: string[] }[] {
  const groups = new Map<string, { qpCode: string; slots: Set<string>; subjects: string[] }>();
  for (const r of rows) {
    const key = paperKey(r.qpCode);
    if (key === '') continue;
    const group = groups.get(key) ?? { qpCode: r.qpCode.trim(), slots: new Set<string>(), subjects: [] };
    group.slots.add(`${r.examDate}|${r.session ?? ''}`);
    group.subjects.push(r.code);
    groups.set(key, group);
  }
  return [...groups.values()].filter((g) => g.slots.size > 1).map((g) => ({ qpCode: g.qpCode, subjects: g.subjects }));
}

export const scheduleStartsSchema = z.object({
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  starts: z
    .array(z.object({ branchId: z.number().int().positive(), date: z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real start date' })]) }))
    .max(500),
});
export type ScheduleStartsInput = z.infer<typeof scheduleStartsSchema>;

export const scheduleGenerateSchema = z.object({
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  /** Schedule one branch, or every branch when null. */
  branchId: z.number().int().positive().nullable(),
  batchYear: z.number().int().nullable(),
  kind: z.enum(['BOTH', 'REGULAR', 'ARREAR']),
  /** Place again the papers that already have a date; without it they are left as they are. */
  replace: z.boolean(),
  /** Free days a student gets between two regular papers. */
  gapDays: z.number({ error: 'Enter the days between papers' }).int().min(0, { error: 'Days between papers cannot be negative' }).max(7, { error: 'Up to 7 days between papers' }),
  /** The most students one session can seat, or null for no limit. */
  seatsPerSession: z.number().int().min(1, { error: 'Seats per session must be at least 1' }).max(100000).nullable(),
});
export type ScheduleGenerateInput = z.infer<typeof scheduleGenerateSchema>;

export interface ScheduleGenerateResult {
  /** What to set on each subject. The screen shows these as unsaved edits. */
  entries: { subjectId: number; examDate: string; session: ExamSession }[];
  /** Papers that could not be placed, with the subjects' codes and why. */
  unplaced: { subjects: string[]; reason: string }[];
  /** Practical, project and other papers that are not written examinations, left for their own schedule. */
  skipped: number;
  /** Rule breaks among dates that were already set and were kept (tick "Schedule again" to replace them). */
  warnings: string[];
}
