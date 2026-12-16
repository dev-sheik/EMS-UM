import { z } from 'zod';

/**
 * Register number = institution code (4) + year (2) + branch code (3) + serial (at least 3 digits), for example 7312 26 103 001.
 */
export const REGISTER_NO_PATTERN = /^\d{12,14}$/;
/** The serial is at least this many digits (001) and grows when a larger starting number is used. */
export const REGISTER_SERIAL_DIGITS = 3;
export const REGISTER_SERIAL_MAX = 99999;

/**
 * Register numbers are given by mode of admission, each from its own range of serials so that the groups never meet:
 * regular from 001, lateral entry from 301, rejoin from 501, transfer from 701, transfer cum rejoin from 901.
 * `end` is the last serial of the range (null: no limit).
 */
export const REGISTER_CATEGORIES = [
  { value: 'REGULAR', label: 'Regular', start: 1, end: 200 },
  { value: 'TRANSFER', label: 'Transfer', start: 701, end: 900 },
  { value: 'LATERAL', label: 'Lateral entry', start: 301, end: 500 },
  { value: 'REJOIN', label: 'Rejoin', start: 501, end: 700 },
  { value: 'TRANSFER_CUM_REJOIN', label: 'Transfer cum rejoin', start: 901, end: null },
] as const;
export type RegisterCategory = (typeof REGISTER_CATEGORIES)[number]['value'];
export const REGISTER_CATEGORY_VALUES = REGISTER_CATEGORIES.map((c) => c.value) as [RegisterCategory, ...RegisterCategory[]];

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
  /** The mode of admission this run numbers. */
  admissionMode: RegisterCategory;
  sortBy: RegisterSortOrder;
  sortDir: RegisterSortDirection;
  /** The serial the run starts from: one more than the highest already used by this mode, else the start of its range. */
  startSerial: number;
  /** Students in this branch and year. */
  totalStudents: number;
  /** Students who already have a register number (they are never changed by a run). */
  alreadyNumbered: number;
  /** Students without a number, by mode of admission. */
  pendingByMode: Record<RegisterCategory, number>;
  /** Students of the chosen mode in this branch and year, numbered or not. */
  inMode: number;
  /** Students a run would number: those of the chosen mode without a number. */
  toNumber: number;
  /** The numbers a run would give, in order (the first rows only). */
  rows: RegisterPreviewRow[];
  /** Why a run cannot go ahead, if so. */
  problems: string[];
}

export const registerGenerateSchema = z.object({
  academicYear: z.number().int().min(2000).max(2100),
  branchId: z.number().int().positive(),
  admissionMode: z.enum(REGISTER_CATEGORY_VALUES).default('REGULAR'),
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
