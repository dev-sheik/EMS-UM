import { z } from 'zod';

/** One exam cycle and whether its results are published. */
export interface PublicationRow {
  cycleId: number;
  examYear: number;
  semester: 'ODD' | 'EVEN';
  term: 'END_SEMESTER' | 'SUPPLEMENTARY';
  /** Name of the cycle, for example "END SEMESTER". */
  name: string;
  published: boolean;
  /** yyyy-mm-dd, or empty */
  publishedOn: string;
  /** Published, and the publication date has arrived: students can see the results. */
  live: boolean;
}

export interface PublicationList {
  rows: PublicationRow[];
}

const date = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Enter the publication date as a date' })]);

export const publicationSaveSchema = z
  .object({
    updates: z
      .array(
        z.object({
          cycleId: z.number().int().positive(),
          published: z.boolean(),
          publishedOn: date,
        }),
      )
      .min(1, { error: 'Nothing to save' })
      .max(200),
  })
  .superRefine((v, ctx) => {
    v.updates.forEach((u, i) => {
      if (u.published && u.publishedOn === '') {
        ctx.addIssue({ code: 'custom', path: ['updates', i, 'publishedOn'], message: 'Enter the publication date for every published row' });
      }
    });
  });
export type PublicationSaveInput = z.infer<typeof publicationSaveSchema>;
