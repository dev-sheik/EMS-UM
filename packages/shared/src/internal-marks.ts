import { z } from 'zod';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption } from './subjects.js';

export type MarkStatus = 'MARK' | 'ABSENT' | 'SHORTAGE' | 'NONE';

/** One cell of the grid: a mark, AB (absent), AS (shortage of attendance), or nothing. */
export interface MarkCell {
  status: MarkStatus;
  mark: number | null;
}

export interface MarksSubject {
  id: number;
  code: string;
  name: string;
  semesterNo: number;
  /** The most an internal mark can be; empty when the subject has no internal maximum set. */
  internalMax: number | null;
}

export interface MarksStudent {
  studentId: number;
  registerNo: string;
  name: string;
  section: string;
  /** The subjects the student is registered for in the cycle. */
  subjectIds: number[];
  /** Saved cells by subject id. */
  marks: Record<number, MarkCell>;
}

export interface MarksFilter {
  cycleId: number | null;
  batchYear: number | null;
  branchId: number | null;
  /** Empty means every section. */
  section: string;
}

export interface MarksData {
  filter: MarksFilter;
  rollExists: boolean;
  subjects: MarksSubject[];
  students: MarksStudent[];
  sections: string[];
  /** Decimal places an internal mark keeps (Exam Settings). */
  decimals: number;
}

export interface MarksScreen extends MarksData {
  cycles: CycleOption[];
  branches: BranchOption[];
  batches: number[];
}

export const marksSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    entries: z
      .array(
        z.object({
          studentId: z.number().int().positive(),
          subjectId: z.number().int().positive(),
          status: z.enum(['MARK', 'ABSENT', 'SHORTAGE', 'NONE']),
          mark: z.number().min(0).max(1000).nullable(),
        }),
      )
      .min(1, { error: 'There is nothing to save' })
      .max(20000, { error: 'Up to 20000 marks can be saved at once' }),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.entries.forEach((e, i) => {
      const key = `${e.studentId}:${e.subjectId}`;
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'A mark is listed twice' });
      seen.add(key);
      if (e.status === 'MARK' && e.mark === null) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'A mark is missing' });
    });
  });
export type MarksSaveInput = z.infer<typeof marksSaveSchema>;

export interface MarksImportError {
  row: number;
  message: string;
}

export interface MarksImportResult {
  /** True when the file was only checked. */
  dryRun: boolean;
  /** True when marks were actually saved. */
  committed: boolean;
  totalRows: number;
  /** Marks in the file that are fine (new or changed). */
  validMarks: number;
  /** Marks in the file that equal what is already saved. */
  unchanged: number;
  errors: MarksImportError[];
}

/** What is typed in a cell, as a status and mark. Empty is nothing; AB is absent; AS is shortage of attendance. */
export function parseMarkText(text: string, decimals: number): { cell: MarkCell } | { error: string } {
  const t = text.trim().toUpperCase();
  if (t === '') return { cell: { status: 'NONE', mark: null } };
  if (t === 'AB') return { cell: { status: 'ABSENT', mark: null } };
  if (t === 'AS') return { cell: { status: 'SHORTAGE', mark: null } };
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: `"${text.trim()}" is not a mark. Enter a number, AB or AS.` };
  const factor = 10 ** decimals;
  return { cell: { status: 'MARK', mark: Math.round(Number(t) * factor) / factor } };
}

/** A cell as it is shown and typed: the mark, AB or AS. */
export function markText(cell: MarkCell | undefined): string {
  if (!cell) return '';
  if (cell.status === 'ABSENT') return 'AB';
  if (cell.status === 'SHORTAGE') return 'AS';
  return cell.status === 'MARK' && cell.mark !== null ? String(cell.mark) : '';
}
