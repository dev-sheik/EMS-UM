import type { SubjectImportResult, SubjectImportRowResult } from './subject-import.js';

/** A staff workbook is checked and saved the same way as a subject or student workbook, and reports the same way. */
export type StaffImportRowResult = SubjectImportRowResult;
export type StaffImportResult = SubjectImportResult;

/** Columns that must be in the file. */
export const STAFF_IMPORT_REQUIRED = ['Name'] as const;
