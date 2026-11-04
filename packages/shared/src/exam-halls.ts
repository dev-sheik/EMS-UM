import { z } from 'zod';

export const NUMBERING_ORDERS = [
  { value: 'VERTICAL', label: 'Vertical' },
  { value: 'HORIZONTAL', label: 'Horizontal' },
] as const;
export type NumberingOrder = (typeof NUMBERING_ORDERS)[number]['value'];

export const SEAT_DIRECTIONS = [
  { value: 'STRAIGHT', label: 'Straight' },
  { value: 'CURVED', label: 'Curved' },
] as const;
export type SeatDirection = (typeof SEAT_DIRECTIONS)[number]['value'];

const dimension = (label: string, singular: string) =>
  z
    .number({ error: `Enter the number of ${label}` })
    .int({ error: `The number of ${label} must be a whole number` })
    .min(1, { error: `There must be at least 1 ${singular}` })
    .max(50, { error: `There cannot be more than 50 ${label}` });

export const examHallSchema = z
  .object({
    name: z.string().trim().min(1, { error: 'Enter the hall name' }).max(60, { error: 'The name can be up to 60 characters' }),
    rowCount: dimension('rows', 'row'),
    columnCount: dimension('columns', 'column'),
    numberingOrder: z.enum(['VERTICAL', 'HORIZONTAL']),
    direction: z.enum(['STRAIGHT', 'CURVED']),
    occupants: z
      .number({ error: 'Enter the number of occupants' })
      .int({ error: 'The number of occupants must be a whole number' })
      .min(1, { error: 'There must be at least 1 occupant' }),
  })
  .superRefine((h, ctx) => {
    if (h.occupants > h.rowCount * h.columnCount) {
      ctx.addIssue({ code: 'custom', path: ['occupants'], message: `The hall has only ${h.rowCount * h.columnCount} seats (${h.rowCount} × ${h.columnCount})` });
    }
  });
export type ExamHallInput = z.infer<typeof examHallSchema>;

export interface ExamHallRecord extends ExamHallInput {
  id: number;
}

/**
 * Seat numbers laid out on the grid, as rows of cells (null = an empty seat).
 * Vertical numbering runs down each column and horizontal runs along each row; "curved"
 * reverses every other column (or row) so numbering continues where the previous one ended.
 */
export function seatGrid(h: Pick<ExamHallInput, 'rowCount' | 'columnCount' | 'numberingOrder' | 'direction' | 'occupants'>): (number | null)[][] {
  const grid: (number | null)[][] = Array.from({ length: h.rowCount }, () => Array<number | null>(h.columnCount).fill(null));
  const lines = h.numberingOrder === 'VERTICAL' ? h.columnCount : h.rowCount;
  const length = h.numberingOrder === 'VERTICAL' ? h.rowCount : h.columnCount;
  let next = 1;
  for (let line = 0; line < lines && next <= h.occupants; line++) {
    const reversed = h.direction === 'CURVED' && line % 2 === 1;
    for (let step = 0; step < length && next <= h.occupants; step++) {
      const position = reversed ? length - 1 - step : step;
      const [row, column] = h.numberingOrder === 'VERTICAL' ? [position, line] : [line, position];
      const rowCells = grid[row];
      if (rowCells) rowCells[column] = next++;
    }
  }
  return grid;
}
