import { z } from 'zod';

/** Periods of a day that a holiday can cover, shown as roman numerals. */
export const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const PERIOD_LABEL: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI', 7: 'VII', 8: 'VIII' };

export const holidaySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Choose the date' }),
    nature: z.string().trim().min(1, { error: 'Enter the nature of the holiday' }).max(120, { error: 'The nature can be up to 120 characters' }),
    isFullDay: z.boolean(),
    periods: z.array(z.number().int().min(1).max(8)).max(8),
  })
  .superRefine((h, ctx) => {
    if (!h.isFullDay && h.periods.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['periods'], message: 'Choose the periods this holiday covers, or tick Full' });
    }
  });
export type HolidayInput = z.infer<typeof holidaySchema>;

export interface HolidayRecord extends HolidayInput {
  id: number;
  /** Weekday name of the date, for example "Sunday". */
  day: string;
}

export const sundaysSchema = z.object({
  year: z.number({ error: 'Enter the year' }).int().min(2000, { error: 'Enter a valid year' }).max(2100, { error: 'Enter a valid year' }),
});
export type SundaysInput = z.infer<typeof sundaysSchema>;

export interface HolidaysList {
  year: number;
  holidays: HolidayRecord[];
}

/** "Full" or the periods covered, for example "I, II". */
export function hoursLabel(h: Pick<HolidayInput, 'isFullDay' | 'periods'>): string {
  return h.isFullDay ? 'Full' : [...h.periods].sort((a, b) => a - b).map((p) => PERIOD_LABEL[p]).join(', ');
}
