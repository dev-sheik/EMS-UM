import { z } from 'zod';
import type { SemesterGradeBand } from './grades.js';
import type { MarkCell } from './internal-marks.js';
import type { CycleOption } from './nominal-roll.js';

export type ExternalStatus = 'MARK' | 'ABSENT' | 'WITHHELD' | 'NONE';

/** One end semester cell: a mark, AB (absent), WH (withheld), or nothing. */
export interface ExternalCell {
  status: ExternalStatus;
  mark: number | null;
}

export type ResultKind = 'PASS' | 'REAPPEAR' | 'ABSENT' | 'WITHHELD' | 'PENDING';

export interface SpecialGrades {
  absent: string;
  reappear: string;
  withheld: string;
}

export interface ResultScheme {
  internalMax: number | null;
  internalMin: number | null;
  externalMax: number | null;
  externalMin: number | null;
  totalMax: number | null;
  totalMin: number | null;
}

export interface ComputedResult {
  total: number | null;
  grade: string;
  gradePoint: number | null;
  result: ResultKind;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The total, grade, grade point and result of one subject.
 * Total = internal + end semester + moderation marks. A pass needs the internal mark, the end semester mark (with
 * moderation marks, which count as end semester marks) and the total to meet their minimums. Withheld and absent in the
 * end semester exam give WH and UA. An internal AB or AS cannot pass. Until both marks are in, the result is pending.
 */
export function computeResult(
  scheme: ResultScheme,
  internal: MarkCell,
  external: ExternalCell,
  moderation: number,
  bands: SemesterGradeBand[],
  special: SpecialGrades,
): ComputedResult {
  if (external.status === 'WITHHELD') return { total: null, grade: special.withheld, gradePoint: null, result: 'WITHHELD' };
  if (external.status === 'ABSENT') return { total: null, grade: special.absent, gradePoint: 0, result: 'ABSENT' };
  if (internal.status === 'ABSENT' || internal.status === 'SHORTAGE') return { total: null, grade: special.reappear, gradePoint: 0, result: 'REAPPEAR' };

  // A subject with no internal marks does not wait for one.
  const hasInternal = (scheme.internalMax ?? 0) > 0;
  const internalMark = internal.status === 'MARK' ? (internal.mark ?? 0) : hasInternal ? null : 0;
  if (external.status !== 'MARK' || internalMark === null) return { total: null, grade: '', gradePoint: null, result: 'PENDING' };

  const externalMark = round2((external.mark ?? 0) + moderation);
  const total = round2(internalMark + externalMark);
  const passed =
    (scheme.internalMin === null || internalMark >= scheme.internalMin) &&
    (scheme.externalMin === null || externalMark >= scheme.externalMin) &&
    (scheme.totalMin === null || total >= scheme.totalMin);
  if (!passed) return { total, grade: special.reappear, gradePoint: 0, result: 'REAPPEAR' };

  const band = bands.find((b) => (b.marksFrom === null || total >= b.marksFrom) && (b.marksTo === null || total <= b.marksTo));
  return { total, grade: band?.grade ?? '', gradePoint: band?.gradePoint ?? null, result: 'PASS' };
}

/** What is typed in an end semester cell: a number, AB for absent, WH for withheld, or nothing. */
export function parseExternalText(text: string, decimals: number): { cell: ExternalCell } | { error: string } {
  const t = text.trim().toUpperCase();
  if (t === '') return { cell: { status: 'NONE', mark: null } };
  if (t === 'AB') return { cell: { status: 'ABSENT', mark: null } };
  if (t === 'WH') return { cell: { status: 'WITHHELD', mark: null } };
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: `"${text.trim()}" is not a mark. Enter a number, AB or WH.` };
  const factor = 10 ** decimals;
  return { cell: { status: 'MARK', mark: Math.round(Number(t) * factor) / factor } };
}

export function externalText(cell: ExternalCell | undefined): string {
  if (!cell) return '';
  if (cell.status === 'ABSENT') return 'AB';
  if (cell.status === 'WITHHELD') return 'WH';
  return cell.status === 'MARK' && cell.mark !== null ? String(cell.mark) : '';
}

/* ---------- the screen ---------- */

export interface ResultRow extends ResultScheme, ComputedResult {
  subjectId: number;
  semesterNo: number;
  code: string;
  name: string;
  credits: number | null;
  /** Absent when the paper's attendance sheet marks the student absent, otherwise present. */
  attendance: 'PRESENT' | 'ABSENT';
  /** The paper's question paper code; attendance is kept per code, so it can be set only when the timetable gives one. */
  qpCode: string;
  internal: MarkCell;
  external: ExternalCell;
  moderation: number;
}

export interface ResultStudent {
  studentId: number;
  name: string;
  registerNo: string;
  rollNo: string;
  branch: string;
  batchYear: number;
  semesterNo: number;
}

export interface StudentResults {
  cycleId: number;
  student: ResultStudent;
  rows: ResultRow[];
  /** True when the cycle's results are published; marks cannot be changed then. */
  published: boolean;
  /** Decimal places a mark keeps (Exam Settings). */
  decimals: number;
}

export interface ResultsScreen {
  cycles: CycleOption[];
}

const internalEntry = z.object({
  subjectId: z.number().int().positive(),
  status: z.enum(['MARK', 'ABSENT', 'SHORTAGE', 'NONE']),
  mark: z.number().min(0).max(1000).nullable(),
});
const externalEntry = z.object({
  subjectId: z.number().int().positive(),
  status: z.enum(['MARK', 'ABSENT', 'WITHHELD', 'NONE']),
  mark: z.number().min(0).max(1000).nullable(),
});

const attendanceEntry = z.object({ subjectId: z.number().int().positive(), present: z.boolean() });

export const resultsSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    studentId: z.number({ error: 'Choose the student' }).int().positive(),
    internal: z.array(internalEntry).max(200),
    external: z.array(externalEntry).max(200),
    attendance: z.array(attendanceEntry).max(200).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.internal.length + v.external.length + v.attendance.length === 0) ctx.addIssue({ code: 'custom', path: [], message: 'There is nothing to save' });
    for (const [list, name] of [[v.internal, 'internal'], [v.external, 'external'], [v.attendance, 'attendance']] as const) {
      const seen = new Set<number>();
      list.forEach((e, i) => {
        if (seen.has(e.subjectId)) ctx.addIssue({ code: 'custom', path: [name, i], message: 'A subject is listed twice' });
        seen.add(e.subjectId);
        if ('status' in e && e.status === 'MARK' && e.mark === null) ctx.addIssue({ code: 'custom', path: [name, i], message: 'A mark is missing' });
      });
    }
  });
export type ResultsSaveInput = z.infer<typeof resultsSaveSchema>;
