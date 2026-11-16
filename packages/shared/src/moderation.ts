import { z } from 'zod';
import type { MarkCell } from './internal-marks.js';
import type { CycleOption } from './nominal-roll.js';
import type { ExternalCell, ResultScheme } from './student-results.js';

export interface ModerationFilter {
  cycleId: number | null;
  batchYear: number | null;
  /** The programme level (degree), for example Under Graduate. */
  levelId: number | null;
  semesterNo: number | null;
  /** Most marks one student can be given in a semester. */
  maxPerSemester: number;
  /** Most marks one subject can be given; empty means the per-semester limit. */
  maxPerSubject: number | null;
}

/**
 * The marks that would make a failed subject pass: the larger of what the end semester minimum and the total minimum
 * still need. Null when moderation cannot help: the internal mark is missing, absent or below its minimum, or the end
 * semester mark is not a mark. Zero means the subject needs nothing.
 */
export function requiredModeration(scheme: ResultScheme, internal: MarkCell, external: ExternalCell): number | null {
  if (external.status !== 'MARK' || external.mark === null) return null;
  const hasInternal = (scheme.internalMax ?? 0) > 0;
  let internalMark = 0;
  if (hasInternal) {
    if (internal.status !== 'MARK' || internal.mark === null) return null;
    internalMark = internal.mark;
    if (scheme.internalMin !== null && internalMark < scheme.internalMin) return null;
  }
  const needExternal = scheme.externalMin === null ? 0 : scheme.externalMin - external.mark;
  const needTotal = scheme.totalMin === null ? 0 : scheme.totalMin - (internalMark + external.mark);
  return Math.max(0, Math.round(Math.max(needExternal, needTotal) * 100) / 100);
}

/** Whether marks of `required` can be given under the limits. */
export function withinLimits(required: number, maxPerSemester: number, maxPerSubject: number | null): boolean {
  return required > 0 && required <= maxPerSemester && (maxPerSubject === null || required <= maxPerSubject);
}

export interface ModerationRow {
  key: string;
  studentId: number;
  subjectId: number;
  branch: string;
  registerNo: string;
  semesterNo: number;
  code: string;
  credits: number | null;
  internalMax: number | null;
  internalMin: number | null;
  internalMark: number | null;
  externalMax: number | null;
  externalMin: number | null;
  externalMark: number | null;
  totalMin: number | null;
  totalMark: number | null;
  /** The moderation marks needed to pass. */
  required: number;
  /** Moderation marks already saved for this row. */
  applied: number;
}

export interface AnalysisLine {
  key: string;
  label: string;
  registered: number;
  passedBefore: number;
  passPercentBefore: number;
  /** Passes that exist only because of moderation. */
  passedAfter: number;
  totalAfter: number;
  passPercentAfter: number;
}

export interface ModerationRunInfo {
  id: number;
  status: 'APPLIED' | 'REVERSED';
  studentsCount: number;
  marksGiven: number;
  appliedAt: string;
}

export interface ModerationData {
  filter: ModerationFilter;
  rows: ModerationRow[];
  course: AnalysisLine[];
  subject: AnalysisLine[];
  summary: AnalysisLine;
  /** The latest run for this scope, applied or reversed. */
  lastRun: ModerationRunInfo | null;
  /** True when the cycle's results are published; moderation cannot be changed then. */
  published: boolean;
}

export interface LevelChoice {
  id: number;
  name: string;
}

export interface ModerationScreen extends ModerationData {
  cycles: CycleOption[];
  levels: LevelChoice[];
  batches: number[];
}

/** Pass percentage to one decimal place. */
export const percent = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);

export const moderationUpdateSchema = z.object({
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  batchYear: z.number({ error: 'Choose the batch' }).int().positive(),
  levelId: z.number({ error: 'Choose the degree' }).int().positive(),
  semesterNo: z.number({ error: 'Choose the semester' }).int().min(1).max(20),
  maxPerSemester: z.number({ error: 'Enter the marks allowed per semester' }).int().min(1, { error: 'The allowance must be at least 1' }).max(50),
  maxPerSubject: z.number().int().min(1).max(50).nullable(),
  /** Rows to apply, as "studentId:subjectId". */
  selected: z.array(z.string().regex(/^\d+:\d+$/)).min(1, { error: 'Select at least one row' }).max(20000),
});
export type ModerationUpdateInput = z.infer<typeof moderationUpdateSchema>;
