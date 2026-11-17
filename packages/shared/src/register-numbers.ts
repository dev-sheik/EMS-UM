import { z } from 'zod';

/**
 * Register number = institution code (4) + year (2) + branch code (3) + serial (at least 3 digits), for example 7312 26 103 001.
 */
export const REGISTER_NO_PATTERN = /^\d{12,14}$/;
/** The serial is at least this many digits (001) and grows when a larger starting number is used. */
export const REGISTER_SERIAL_DIGITS = 3;
export const REGISTER_SERIAL_MAX = 99999;

export const REGISTER_SORT_ORDERS = [
  { value: 'NAME', label: 'Student name (A to Z), then admission number' },
  { value: 'ADMISSION_NO', label: 'Admission number' },
] as const;
export type RegisterSortOrder = (typeof REGISTER_SORT_ORDERS)[number]['value'];

export const REGISTER_SORT_DIRECTIONS = [
  { value: 'ASC', label: 'Ascending (A to Z, lowest first)' },
  { value: 'DESC', label: 'Descending (Z to A, highest first)' },
] as const;
export type RegisterSortDirection = (typeof REGISTER_SORT_DIRECTIONS)[number]['value'];

/** The parts of the prefix, each shown to the user so they can be checked before anything is saved. */
export interface RegisterPrefix {
  /** From Institution Settings; empty when not set yet. */
  institutionCode: string;
  /** Last two digits of the academic year. */
  yearCode: string;
  /** The branch's own code, 3 digits; empty when the branch code is not 3 digits. */
  branchCode: string;
  /** institutionCode + yearCode + branchCode when all three are valid, otherwise empty. */
  prefix: string;
}

export interface RegisterPreviewRow {
  studentId: number;
  admissionNo: string;
  name: string;
  registerNo: string;
}

export interface RegisterPreview extends RegisterPrefix {
  academicYear: number;
  branchId: number;
  branchName: string;
  sortBy: RegisterSortOrder;
  sortDir: RegisterSortDirection;
  /** The serial the run starts from (one more than the highest already used with this prefix). */
  startSerial: number;
  /** Students in this branch and year. */
  totalStudents: number;
  /** Students who already have a register number (they are never changed by a run). */
  alreadyNumbered: number;
  /** Lateral-entry students without a number; these are numbered one by one by hand. */
  lateralPending: number;
  /** Students a run would number. */
  toNumber: number;
  /** The numbers a run would give, in order (the first rows only). */
  rows: RegisterPreviewRow[];
  /** Why a run cannot go ahead, if so. */
  problems: string[];
}

export const registerGenerateSchema = z.object({
  academicYear: z.number().int().min(2000).max(2100),
  branchId: z.number().int().positive(),
  sortBy: z.enum(['NAME', 'ADMISSION_NO']),
  sortDir: z.enum(['ASC', 'DESC']),
  startSerial: z.number().int().min(1, { error: 'The starting number must be at least 1' }).max(REGISTER_SERIAL_MAX, { error: 'The starting number can be at most 99999' }),
  /** The prefix the user checked on screen; the run is refused if it is no longer the right one. */
  confirmedPrefix: z.string().regex(/^\d{9}$/, { error: 'Confirm the prefix first' }),
});
export type RegisterGenerateInput = z.infer<typeof registerGenerateSchema>;

export interface RegisterGenerateResult {
  numbered: number;
  first: string;
  last: string;
}

export const registerManualSchema = z.object({
  registerNo: z.string().trim().regex(REGISTER_NO_PATTERN, { error: 'The register number must be 12 to 14 digits' }),
});
export type RegisterManualInput = z.infer<typeof registerManualSchema>;
