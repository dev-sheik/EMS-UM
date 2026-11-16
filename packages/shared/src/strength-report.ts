import type { CycleOption } from './nominal-roll.js';

export interface StrengthRow {
  branchId: number;
  /** The degree and branch, for example "Under Graduate › Engineering › BE-CSE". */
  programme: string;
  batchYear: number;
  male: number;
  female: number;
  /** Students whose gender is not recorded. */
  notStated: number;
  total: number;
}

export interface StrengthTotals {
  male: number;
  female: number;
  notStated: number;
  total: number;
}

export interface StrengthData {
  cycleId: number | null;
  rows: StrengthRow[];
  totals: StrengthTotals;
}

export interface StrengthScreen extends StrengthData {
  cycles: CycleOption[];
}

export function sumStrength(rows: readonly StrengthRow[]): StrengthTotals {
  return rows.reduce(
    (t, r) => ({ male: t.male + r.male, female: t.female + r.female, notStated: t.notStated + r.notStated, total: t.total + r.total }),
    { male: 0, female: 0, notStated: 0, total: 0 },
  );
}
