import type { SemesterGradeBand } from './grades.js';
import type { MarkCell } from './internal-marks.js';
import type { CycleOption } from './nominal-roll.js';
import type { ExternalCell, ResultKind, SpecialGrades } from './student-results.js';
import { computeResult } from './student-results.js';
import type { BranchOption } from './subjects.js';

/**
 * Mark Entry (consolidated): the marks of one exam cycle, batch and branch, entered by uploading an Excel sheet.
 *
 * The end semester columns follow the valuation:
 *   VAL  the answer script's valuation mark, out of VAL Max (the valuation maximum less the online exam part);
 *   OEX  the online exam mark, out of OEX Max (the subject's online exam maximum, often 0);
 *   CON  VAL + OEX, out of CON Max (the valuation maximum: the subject's EXT. MAX., or its external maximum when not set);
 *   ESE  CON converted to the end semester maximum, rounded to a whole mark (51 of 100 → 30.6 → 31 of 60).
 * TOT = CIA + ESE (+ moderation marks). The result, grade and grade point come from the same rules as every other screen.
 */

export type PaperKind = 'REGULAR' | 'ARREAR' | 'BOTH';

/** The maxima and minima of a subject as the mark sheet shows them. */
export interface MarkSheetScheme {
  credits: number | null;
  ciaMax: number | null;
  ciaMin: number | null;
  eseMax: number | null;
  eseMin: number | null;
  oexMax: number;
  valMax: number | null;
  conMax: number | null;
  totMax: number | null;
  totMin: number | null;
}

export function markSheetScheme(s: {
  credits: number | null;
  internalMax: number | null;
  internalMin: number | null;
  externalMax: number | null;
  externalMin: number | null;
  totalMax: number | null;
  totalMin: number | null;
  externalValuationMax: number | null;
  onlineExamMax: number;
}): MarkSheetScheme {
  const conMax = s.externalValuationMax ?? s.externalMax;
  const oexMax = s.onlineExamMax ?? 0;
  return {
    credits: s.credits,
    ciaMax: s.internalMax,
    ciaMin: s.internalMin,
    eseMax: s.externalMax,
    eseMin: s.externalMin,
    oexMax,
    valMax: conMax === null ? null : conMax - oexMax,
    conMax,
    totMax: s.totalMax,
    totMin: s.totalMin,
  };
}

/**
 * CON (out of CON Max) converted to the end semester maximum. When the two maxima are the same the mark is kept as it is;
 * otherwise it is rounded to a whole mark, halves up. The multiplication comes first so that 87.5 × 60 / 100 is exactly 52.5.
 */
export function convertToEse(con: number, conMax: number | null, eseMax: number | null): number {
  if (conMax === null || eseMax === null || conMax === 0 || conMax === eseMax) return con;
  return Math.floor((con * eseMax) / conMax + 0.5 + 1e-9);
}

/** What RES. shows for a result. */
export const RESULT_TEXT: Record<ResultKind, string> = { PASS: 'PASS', REAPPEAR: 'RA', ABSENT: 'AB', WITHHELD: 'WH', PENDING: '' };

/** The words accepted in the RES. column of an upload for each result. */
export const RESULT_WORDS: Record<ResultKind, readonly string[]> = {
  PASS: ['PASS', 'P'],
  REAPPEAR: ['RA', 'FAIL', 'F', 'U', 'REAPPEAR'],
  ABSENT: ['AB', 'UA', 'ABSENT'],
  WITHHELD: ['WH', 'WITHHELD'],
  PENDING: [''],
};

/** What the VAL column of a sheet holds: a mark, AB (absent in the end semester exam) or WH (withheld). */
export type ValCell = { status: 'MARK'; mark: number } | { status: 'ABSENT' | 'WITHHELD'; mark: null };

export interface SheetMarks {
  cia: MarkCell;
  val: ValCell;
  oex: number;
}

export interface SheetResult {
  con: number | null;
  ese: number | null;
  external: ExternalCell;
  total: number | null;
  grade: string;
  gradePoint: number | null;
  result: ResultKind;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** CON, ESE, total, grade, grade point and result of one subject from its sheet marks. */
export function computeSheetResult(
  scheme: MarkSheetScheme,
  marks: SheetMarks,
  moderation: number,
  bands: SemesterGradeBand[],
  special: SpecialGrades,
): SheetResult {
  let external: ExternalCell;
  let con: number | null = null;
  let ese: number | null = null;
  if (marks.val.status === 'MARK') {
    con = round2(marks.val.mark + marks.oex);
    ese = convertToEse(con, scheme.conMax, scheme.eseMax);
    external = { status: 'MARK', mark: ese };
  } else {
    external = { status: marks.val.status, mark: null };
  }
  const r = computeResult(
    { internalMax: scheme.ciaMax, internalMin: scheme.ciaMin, externalMax: scheme.eseMax, externalMin: scheme.eseMin, totalMax: scheme.totMax, totalMin: scheme.totMin },
    marks.cia,
    external,
    moderation,
    bands,
    special,
  );
  return { con, ese, external, ...r };
}

/* ---------- the screen ---------- */

export interface MarkEntryScreen {
  cycles: CycleOption[];
  branches: BranchOption[];
  /** Every batch (admission year) that has students. */
  batches: number[];
}

export interface MarkEntryFilter {
  cycleId: number | null;
  batchYear: number | null;
  branchId: number | null;
  papers: PaperKind;
  /** Empty means every question paper. */
  qpCode: string;
}

export interface MarkEntryRow extends MarkSheetScheme {
  studentId: number;
  subjectId: number;
  dummyNo: number | null;
  registerNo: string;
  name: string;
  batchYear: number;
  major: string;
  qpCode: string;
  subjectCode: string;
  subjectName: string;
  kind: 'REGULAR' | 'ARREAR' | 'IMPROVEMENT';
  semesterNo: number;
  /** As typed: a mark, AB or AS; empty when not entered. */
  ciaMark: string;
  oexMark: number | null;
  /** As typed: a mark, AB or WH; empty when not entered. */
  valMark: string;
  conMark: number | null;
  eseMark: number | null;
  moderation: number;
  totMark: number | null;
  result: ResultKind;
  grade: string;
  gradePoint: number | null;
}

export interface MarkEntryData {
  filter: MarkEntryFilter;
  /** The question paper codes of the batch and branch's registrations in the cycle, for the Q.P. code choice. */
  qpCodes: string[];
  rows: MarkEntryRow[];
  /** True when the cycle's results are published; marks cannot be uploaded then. */
  published: boolean;
}

/** The columns of the mark sheet, in order. The upload needs every one of them (S.No and Name may be empty). */
export const MARK_SHEET_COLUMNS = [
  'S.No',
  'Dummy Number',
  'Register Number',
  'Batch',
  'Major',
  'Q.P.Code',
  'Sub.Code',
  'CR.',
  'CIA Max',
  'CIA Min',
  'CIA Mark',
  'ESE Max',
  'ESE Min',
  'OEX Max',
  'OEX Mark',
  'VAL Max',
  'VAL Mark',
  'CON Max',
  'CON Mark',
  'TOT Max',
  'TOT Min',
  'ESE Mark',
  'TOT Mark',
  'RES.',
  'GR.',
  'G.P.',
  'SEM',
  'Student Name',
] as const;
export type MarkSheetColumn = (typeof MARK_SHEET_COLUMNS)[number];
