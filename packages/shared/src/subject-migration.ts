import { z } from 'zod';

/** Subjects carried over from one academic year / branch to another, each under a (possibly new) code. */
export const subjectMigrateSchema = z.object({
  toYear: z.number({ error: 'Choose the year to migrate to' }).int().min(2000, { error: 'Enter a valid academic year' }).max(2100, { error: 'Enter a valid academic year' }),
  toBranchId: z.number({ error: 'Choose the course to migrate to' }).int().positive({ error: 'Choose the course to migrate to' }),
  /** Handling staff are usually different in a new year, so they are left behind unless asked for. */
  copyStaff: z.boolean(),
  items: z
    .array(
      z.object({
        subjectId: z.number().int().positive(),
        newCode: z.string().trim().min(1, { error: 'Enter the new code' }).max(30, { error: 'The code can be up to 30 characters' }),
      }),
    )
    .min(1, { error: 'Choose at least one subject to migrate' })
    .max(500, { error: 'Migrate up to 500 subjects at a time' }),
});
export type SubjectMigrateInput = z.infer<typeof subjectMigrateSchema>;

export interface SubjectMigrateRowResult {
  subjectId: number;
  code: string;
  newCode: string;
  /** Why this row could not be migrated; null when it is fine. */
  error: string | null;
}

export interface SubjectMigrateResult {
  /** Subjects created; 0 when any row has an error (nothing is saved then). */
  migrated: number;
  rows: SubjectMigrateRowResult[];
}
