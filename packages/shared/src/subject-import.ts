/** Result of checking or importing a subject workbook (Excel upload). */

export interface SubjectImportRowResult {
  /** The row number in the sheet, as the user sees it in Excel. */
  row: number;
  code: string;
  name: string;
  /** Where it goes, for example "2024 · CIVIL (103)"; empty when the branch could not be found. */
  target: string;
  errors: string[];
  /** Things that were accepted but are worth a look (a board that will be created, a value that was assumed). */
  notes: string[];
}

export interface SubjectImportResult {
  /** True when nothing was saved (a check only). */
  dryRun: boolean;
  total: number;
  /** Rows without errors. */
  valid: number;
  /** Rows saved; 0 for a check, and 0 when any row has an error (nothing is saved then). */
  imported: number;
  /** Header names in the file that were not recognised and were ignored. */
  ignoredColumns: string[];
  rows: SubjectImportRowResult[];
}

/** Columns that must be in the file for the import to make sense. */
export const SUBJECT_IMPORT_REQUIRED = ['Year', 'Major', 'SemesterNo', 'Code', 'Name'] as const;
