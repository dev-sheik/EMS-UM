import { z } from 'zod';
import type { ApplicationInstitution } from './exam-applications.js';
import type { BranchOption } from './subjects.js';

export interface GradeSheetCourse {
  semesterNo: number;
  code: string;
  title: string;
  credits: number | null;
  /** False for courses whose credits are left out of the CGPA (subjects marked ALC). */
  inCgpa: boolean;
  grade: string;
  gradePoint: number | null;
  /** For example "Odd semester 2025". */
  passedOn: string;
}

/**
 * Credits times grade point over credits, for the courses that have credits; null when there are none.
 * Courses left out of the CGPA (subjects marked ALC) add neither credits nor grade points.
 */
export function cgpaOf(
  courses: (Pick<GradeSheetCourse, 'credits' | 'gradePoint'> & { inCgpa?: boolean })[],
  decimals: number,
): { cgpa: number | null; credits: number } {
  let weighted = 0;
  let credits = 0;
  for (const c of courses) {
    if (c.inCgpa === false || c.credits === null || c.credits <= 0 || c.gradePoint === null) continue;
    weighted += c.credits * c.gradePoint;
    credits += c.credits;
  }
  if (credits === 0) return { cgpa: null, credits: 0 };
  const factor = 10 ** decimals;
  return { cgpa: Math.round((weighted / credits) * factor) / factor, credits: Math.round(credits * 100) / 100 };
}

export interface GradeSheetStudentRow {
  studentId: number;
  name: string;
  registerNo: string;
  /** Courses with a pass in a published cycle. */
  cleared: number;
  /** Registered courses without a pass yet. */
  notCleared: number;
  cgpa: number | null;
  lastSerial: string;
}

export interface GradeSheetScreen {
  batches: number[];
  branches: BranchOption[];
  batchYear: number | null;
  branchId: number | null;
  students: GradeSheetStudentRow[];
}

export interface GradeSheetIssueRecord {
  id: number;
  serialNo: string;
  folioNo: string;
  isDuplicate: boolean;
  copyOfSerial: string;
  printedAt: string;
}

export interface GradeSheet {
  institution: ApplicationInstitution;
  student: {
    studentId: number;
    name: string;
    registerNo: string;
    umisNo: string;
    dateOfBirth: string;
    branch: string;
    regulation: string;
    photo: string | null;
  };
  examTitle: string;
  medium: string;
  /** The latest published exam in which the student took a paper, for example "Even semester 2026". */
  lastAppearance: string;
  courses: GradeSheetCourse[];
  totalCredits: number;
  cgpa: number | null;
  /** Final classification for the CGPA, empty when there is no scheme for the batch. */
  classification: string;
  notCleared: number;
  /** Earlier issues, newest first. */
  issues: GradeSheetIssueRecord[];
  /** The serial number the next issue would get. */
  nextSerial: string;
  showCoeSignature: boolean;
  showPrincipalSignature: boolean;
}

export const gradeSheetIssueSchema = z.object({
  studentId: z.number({ error: 'Choose the student' }).int().positive(),
  folioNo: z.string().trim().max(30, { error: 'The folio number can be up to 30 characters' }),
  /** Left empty, the next serial number is used. */
  serialNo: z.string().trim().max(40, { error: 'The serial number can be up to 40 characters' }),
  duplicate: z.boolean(),
});
export type GradeSheetIssueInput = z.infer<typeof gradeSheetIssueSchema>;

export interface GradeSheetIssued {
  sheet: GradeSheet;
  issue: GradeSheetIssueRecord;
}
