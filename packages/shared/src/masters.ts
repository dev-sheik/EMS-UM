import { z } from 'zod';

/**
 * Setup → Entity Setting: the lists other screens choose from.
 *  - A batch is an admission year (for example 2025). Every batch / academic year dropdown lists these.
 *  - A regulation is the year a syllabus scheme starts (for example 2024); it changes about once in four years and is
 *    not tied to any one batch. Every regulation dropdown lists these.
 *  - Boards and departments are the names subjects and staff belong to.
 */
export type MasterList = 'batches' | 'regulations' | 'boards' | 'departments';

export const MASTER_LISTS: readonly { key: MasterList; title: string; singular: string; kind: 'year' | 'name' }[] = [
  { key: 'batches', title: 'Batches', singular: 'batch', kind: 'year' },
  { key: 'regulations', title: 'Regulations', singular: 'regulation', kind: 'year' },
  { key: 'boards', title: 'Boards', singular: 'board', kind: 'name' },
  { key: 'departments', title: 'Departments', singular: 'department', kind: 'name' },
];

/** One entry of a list, with how many records use it (an entry in use cannot be deleted). */
export interface MasterEntry {
  id: number;
  /** The year as text for batches and regulations, the name for boards and departments. */
  value: string;
  /** Where it is used, for example "12 students, 40 subjects"; empty when unused. */
  usedBy: string;
}

export interface MastersScreen {
  batches: MasterEntry[];
  regulations: MasterEntry[];
  boards: MasterEntry[];
  departments: MasterEntry[];
}

export const masterYearSchema = z.object({
  year: z
    .number({ error: 'Enter the year' })
    .int({ error: 'Enter a year such as 2025' })
    .min(2000, { error: 'Enter a year such as 2025' })
    .max(2100, { error: 'Enter a year such as 2025' }),
});
export type MasterYearInput = z.infer<typeof masterYearSchema>;

export const masterNameSchema = z.object({
  name: z.string().trim().min(1, { error: 'Enter a name' }).max(120, { error: 'The name can be up to 120 characters' }),
});
export type MasterNameInput = z.infer<typeof masterNameSchema>;

/** Years for a dropdown, newest first, keeping a value that is stored but no longer in the list so it still shows. */
export function yearChoices(list: readonly number[], current?: number | string | null): number[] {
  const years = new Set(list);
  const n = typeof current === 'string' ? Number(current) : current;
  if (n !== null && n !== undefined && Number.isInteger(n) && n > 0) years.add(n);
  return [...years].sort((a, b) => b - a);
}
