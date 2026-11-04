import { z } from 'zod';

/* ---------- non-letter grade classes (ECA classifications) ---------- */

export const nonLetterGradeSchema = z
  .object({
    code: z.string().trim().min(1, { error: 'Enter a code' }).max(10, { error: 'The code can be up to 10 characters' }),
    description: z.string().trim().min(1, { error: 'Enter a description' }).max(60, { error: 'The description can be up to 60 characters' }),
    isPass: z.boolean(),
    isReappear: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.isPass && v.isReappear) {
      ctx.addIssue({ code: 'custom', path: ['isReappear'], message: 'A class cannot be both a pass and a re-appear' });
    }
  });
export type NonLetterGradeInput = z.infer<typeof nonLetterGradeSchema>;

export interface NonLetterGradeRecord extends NonLetterGradeInput {
  id: number;
}

/* ---------- schemes that apply from a batch onwards ---------- */

const batchYear = z
  .number({ error: 'Enter the batch year' })
  .int({ error: 'The batch must be a whole number' })
  .min(1990, { error: 'Enter a valid batch year' })
  .max(2100, { error: 'Enter a valid batch year' });

/** Ranges must not overlap. Reports the first row that overlaps the one before it (in range order). */
function checkRanges(
  ctx: z.RefinementCtx,
  list: string,
  rows: { from: number; to: number; index: number }[],
  label: string,
) {
  rows.forEach((r) => {
    if (r.from > r.to) ctx.addIssue({ code: 'custom', path: [list, r.index, 'to'], message: `${label}: the "from" value cannot be more than the "to" value` });
  });
  const sorted = [...rows].sort((a, b) => a.from - b.from);
  sorted.forEach((row, i) => {
    const previous = sorted[i - 1];
    if (previous && row.from <= previous.to) {
      ctx.addIssue({ code: 'custom', path: [list, row.index, 'from'], message: `${label}: this range overlaps another range` });
    }
  });
}

/* Semester grades */

export interface SemesterGradeBand {
  marksFrom: number | null;
  marksTo: number | null;
  classification: string;
  grade: string;
  gradePoint: number | null;
}

export const semesterGradeSchemeSchema = z
  .object({
    effectiveFrom: batchYear,
    bands: z
      .array(
        z.object({
          marksFrom: z.number({ error: 'Enter the marks from' }).min(0, { error: 'Marks cannot be negative' }).max(1000, { error: 'Marks cannot be more than 1000' }),
          marksTo: z.number({ error: 'Enter the marks to' }).min(0, { error: 'Marks cannot be negative' }).max(1000, { error: 'Marks cannot be more than 1000' }),
          classification: z.string().trim().max(30, { error: 'The classification can be up to 30 characters' }),
          grade: z.string().trim().min(1, { error: 'Enter the grade' }).max(10, { error: 'The grade can be up to 10 characters' }),
          gradePoint: z.number({ error: 'Enter the grade point' }).min(0, { error: 'The grade point cannot be negative' }).max(20, { error: 'The grade point cannot be more than 20' }),
        }),
      )
      .min(1, { error: 'Add at least one grade range' })
      .max(30, { error: 'A scheme can have up to 30 grade ranges' }),
  })
  .superRefine((v, ctx) => {
    checkRanges(ctx, 'bands', v.bands.map((b, index) => ({ from: b.marksFrom, to: b.marksTo, index })), 'Marks');
  });
export type SemesterGradeSchemeInput = z.infer<typeof semesterGradeSchemeSchema>;

export interface SemesterGradeScheme {
  id: number;
  effectiveFrom: number;
  bands: SemesterGradeBand[];
  updatedAt: string;
}

/* Final classification */

export interface FinalClassificationBand {
  cgpaFrom: number | null;
  cgpaTo: number | null;
  grade: string;
  firstAttemptClassification: string;
  arrearClassification: string;
  rejoinClassification: string;
}

const classText = (label: string) => z.string().trim().max(60, { error: `${label} can be up to 60 characters` });

export const finalClassificationSchemeSchema = z
  .object({
    effectiveFrom: batchYear,
    bands: z
      .array(
        z.object({
          cgpaFrom: z.number({ error: 'Enter the CGPA from' }).min(0, { error: 'CGPA cannot be negative' }).max(10, { error: 'CGPA cannot be more than 10' }),
          cgpaTo: z.number({ error: 'Enter the CGPA to' }).min(0, { error: 'CGPA cannot be negative' }).max(10, { error: 'CGPA cannot be more than 10' }),
          grade: z.string().trim().min(1, { error: 'Enter the grade' }).max(10, { error: 'The grade can be up to 10 characters' }),
          firstAttemptClassification: classText('The first attempt classification'),
          arrearClassification: classText('The cleared with arrear classification'),
          rejoinClassification: classText('The rejoin classification'),
        }),
      )
      .min(1, { error: 'Add at least one CGPA range' })
      .max(30, { error: 'A scheme can have up to 30 CGPA ranges' }),
  })
  .superRefine((v, ctx) => {
    checkRanges(ctx, 'bands', v.bands.map((b, index) => ({ from: b.cgpaFrom, to: b.cgpaTo, index })), 'CGPA');
  });
export type FinalClassificationSchemeInput = z.infer<typeof finalClassificationSchemeSchema>;

export interface FinalClassificationScheme {
  id: number;
  effectiveFrom: number;
  bands: FinalClassificationBand[];
  updatedAt: string;
}
