import type { SubjectImportResult, SubjectImportRowResult } from './subject-import.js';

/** A student workbook is checked and saved the same way as a subject workbook, and reports the same way. */
export type StudentImportRowResult = SubjectImportRowResult;
export type StudentImportResult = SubjectImportResult;

/** Columns that must be in the file. */
export const STUDENT_IMPORT_REQUIRED = ['Admission no', 'Year', 'Major', 'Name'] as const;
