import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption } from './subjects.js';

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
  /** The academic year the subject was offered. */
  subjectYear: number;
  branchId: number;
  branch: string;
  /** Students registered as regular for it in this cycle. */
  regular: number;
  /** Students registered as arrear or improvement. */
  arrear: number;
  /** Students of the branch who are in this subject's semester in this cycle, registered or not. */
  eligible: number;
  /** The batches those students belong to, oldest first. */
  batches: number[];
  /** The same counts for each batch, so a screen filtered to one batch shows that batch's students only. */
  byBatch: { batchYear: number; regular: number; arrear: number }[];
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
});
export type ScheduleGenerateInput = z.infer<typeof scheduleGenerateSchema>;

export interface ScheduleGenerateResult {
  /** What to set on each subject. The screen shows these as unsaved edits. */
  entries: { subjectId: number; examDate: string; session: ExamSession }[];
  /** Papers that could not be placed, with the subjects' codes and why. */
  unplaced: { subjects: string[]; reason: string }[];
}
