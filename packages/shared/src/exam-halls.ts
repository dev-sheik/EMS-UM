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

/** A physical seat position on the hall grid: 1-based row and column, counted from the front-left corner. */
export const seatPositionSchema = z.object({ row: z.number().int().min(1), column: z.number().int().min(1) });
export type SeatPosition = z.infer<typeof seatPositionSchema>;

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
    /**
     * Damaged seats, stored by their permanent row and column on the grid, never by seat number
     * (numbers change with the numbering order and direction; the physical seat does not).
     */
    damagedSeats: z.array(seatPositionSchema).default([]),
  })
  .superRefine((h, ctx) => {
    if (h.occupants > h.rowCount * h.columnCount) {
      ctx.addIssue({ code: 'custom', path: ['occupants'], message: `The hall has only ${h.rowCount * h.columnCount} seats (${h.rowCount} × ${h.columnCount})` });
    }
  })
  // Drop repeats and positions outside the grid (the hall got smaller); order them row by row.
  .transform((h) => ({ ...h, damagedSeats: normalizeDamagedSeats(h.damagedSeats, h) }));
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

/** Damaged positions without repeats, inside the grid, sorted by row then column. */
export function normalizeDamagedSeats(seats: readonly SeatPosition[], h: { rowCount: number; columnCount: number }): SeatPosition[] {
  const seen = new Map<string, SeatPosition>();
  for (const { row, column } of seats) {
    if (row >= 1 && row <= h.rowCount && column >= 1 && column <= h.columnCount) seen.set(`${row}:${column}`, { row, column });
  }
  return [...seen.values()].sort((a, b) => a.row - b.row || a.column - b.column);
}

export const isSeatDamaged = (seats: readonly SeatPosition[], row: number, column: number): boolean => seats.some((s) => s.row === row && s.column === column);

/** Seat numbers of the damaged seats under the hall's current layout, ascending. */
export function damagedSeatNumbers(h: Pick<ExamHallInput, 'rowCount' | 'columnCount' | 'numberingOrder' | 'direction' | 'occupants' | 'damagedSeats'>): number[] {
  const grid = seatGrid(h);
  const numbers: number[] = [];
  for (const { row, column } of h.damagedSeats) {
    const n = grid[row - 1]?.[column - 1];
    if (n != null) numbers.push(n);
  }
  return numbers.sort((a, b) => a - b);
}

/** Seats that can be given to students: the occupants minus the damaged seats that hold a seat number. */
export function availableSeatCount(h: Parameters<typeof damagedSeatNumbers>[0]): number {
  return h.occupants - damagedSeatNumbers(h).length;
}

/**
 * Seat numbers a student may be seated in, ascending. Damaged seats are left out; the other seats
 * keep their numbers. Use this (never 1..occupants) wherever students are allocated to a hall.
 */
export function allocatableSeats(h: Parameters<typeof damagedSeatNumbers>[0]): number[] {
  const damaged = new Set(damagedSeatNumbers(h));
  return Array.from({ length: h.occupants }, (_, i) => i + 1).filter((n) => !damaged.has(n));
}
