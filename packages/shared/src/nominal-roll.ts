import { z } from 'zod';
import type { BranchOption } from './subjects.js';

export const REGISTRATION_KINDS = [
  { value: 'REGULAR', label: 'Regular' },
  { value: 'ARREAR', label: 'Arrear' },
  { value: 'IMPROVEMENT', label: 'Improvement' },
] as const;
export type RegistrationKind = (typeof REGISTRATION_KINDS)[number]['value'];

/** AUTO: put there by "Auto". MANUAL: added or ticked by a person, and kept when "Auto" is run again. */
export type RegistrationOrigin = 'AUTO' | 'MANUAL';

/**
 * The semester a student is in for an exam cycle, worked out from the batch they joined.
 * An Odd cycle is the first semester of the academic year and an Even cycle the second. A student who
 * joined later than semester 1 (a lateral entry, or a rejoin or transfer) starts that many semesters in.
 */
export function studentSemester(
  cycle: { year: number; semester: 'ODD' | 'EVEN' },
  batchYear: number,
  semesterAdmitted: number | null,
): number {
  return (cycle.year - batchYear) * 2 + (cycle.semester === 'ODD' ? 1 : 2) + ((semesterAdmitted ?? 1) - 1);
}

/* ---------- save payload ---------- */

export const nominalRollSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    batchYear: z.number({ error: 'Choose the batch' }).int().min(2000, { error: 'Enter a valid batch' }).max(2100, { error: 'Enter a valid batch' }),
    branchId: z.number({ error: 'Choose the programme / branch' }).int().positive(),
    /** The `version` of the roll when it was loaded; the save is refused when someone has changed it since. Null when no roll was stored. */
    version: z.string().nullable(),
    students: z
      .array(
        z.object({
          studentId: z.number().int().positive(),
          semesterNo: z.number().int().min(1, { error: 'The semester must be at least 1' }).max(20, { error: 'The semester cannot be more than 20' }),
          subjects: z
            .array(
              z.object({
                subjectId: z.number().int().positive(),
                kind: z.enum(['REGULAR', 'ARREAR', 'IMPROVEMENT']),
                origin: z.enum(['AUTO', 'MANUAL']),
              }),
            )
            .max(40, { error: 'A student can register for up to 40 subjects' }),
        }),
      )
      .max(3000, { error: 'A nominal roll can hold up to 3000 students' }),
  })
  .superRefine((roll, ctx) => {
    const seenStudents = new Set<number>();
    roll.students.forEach((s, i) => {
      if (seenStudents.has(s.studentId)) ctx.addIssue({ code: 'custom', path: ['students', i], message: 'A student is listed twice' });
      seenStudents.add(s.studentId);
      const seenSubjects = new Set<number>();
      s.subjects.forEach((sub, j) => {
        if (seenSubjects.has(sub.subjectId)) ctx.addIssue({ code: 'custom', path: ['students', i, 'subjects', j], message: 'A subject is listed twice for the same student' });
        seenSubjects.add(sub.subjectId);
      });
    });
  });
export type NominalRollSaveInput = z.infer<typeof nominalRollSaveSchema>;

/* ---------- screen payloads ---------- */

export interface CycleOption {
  id: number;
  year: number;
  semester: 'ODD' | 'EVEN';
  term: 'END_SEMESTER' | 'SUPPLEMENTARY';
  name: string;
  isCurrent: boolean;
}

/** A subject shown in the roll's paper columns. */
export interface RollSubject {
  id: number;
  code: string;
  name: string;
  semesterNo: number;
  academicYear: number;
  subjectType: 'COMMON' | 'OPTIONAL';
}

export interface RollStudent {
  studentId: number;
  registerNo: string;
  admissionNo: string;
  name: string;
  semesterNo: number;
  /** The subjects this student can be registered for in this cycle (their semester and regulation), in paper order. */
  candidateIds: number[];
  subjects: { subjectId: number; kind: RegistrationKind; origin: RegistrationOrigin }[];
}

export interface NominalRollFilter {
  cycleId: number | null;
  batchYear: number | null;
  branchId: number | null;
}

export interface NominalRollData {
  filter: NominalRollFilter;
  /** Batches that have students in the chosen branch, newest first. */
  batches: number[];
  /** True when this is exactly what is stored; false for a roll that "Auto" has just generated and nobody has saved. */
  saved: boolean;
  /** True when a roll has been saved for this cycle, batch and branch (so "Auto" will keep its manual entries). */
  exists: boolean;
  /** Identifies the stored roll as loaded (its last change), to be sent back on Save so that clashing edits are noticed. Null when no roll is stored. */
  version: string | null;
  students: RollStudent[];
  /** Every subject mentioned by the students above (their candidates and anything extra, such as arrears). */
  subjects: RollSubject[];
}

export interface NominalRollScreen extends NominalRollData {
  /** The academic years created under Programmes & Branches, newest first: the choices for "exam held" and "batch". */
  academicYears: number[];
  cycles: CycleOption[];
  branches: BranchOption[];
}

/* ---------- student-level changes (Student Subject Changes screen) ---------- */

const entry = z.object({
  subjectId: z.number().int().positive(),
  kind: z.enum(['REGULAR', 'ARREAR', 'IMPROVEMENT']),
  origin: z.enum(['AUTO', 'MANUAL']),
});

/** Saves one student's registrations for a cycle. */
export const studentSubjectsSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    subjects: z.array(entry).max(40, { error: 'A student can register for up to 40 subjects' }),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<number>();
    v.subjects.forEach((sub, i) => {
      if (seen.has(sub.subjectId)) ctx.addIssue({ code: 'custom', path: ['subjects', i], message: 'A subject is listed twice' });
      seen.add(sub.subjectId);
    });
  });
export type StudentSubjectsSaveInput = z.infer<typeof studentSubjectsSaveSchema>;

/** A student takes one subject in place of the one they were due to take. */
export const subjectChangeSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    studentId: z.number().int().positive(),
    actualSubjectId: z.number({ error: 'Choose the subject the student was due to take' }).int().positive(),
    changedSubjectId: z.number({ error: 'Choose the subject taken instead' }).int().positive(),
    remarks: z.string().trim().max(200, { error: 'The remarks can be up to 200 characters' }),
  })
  .refine((v) => v.actualSubjectId !== v.changedSubjectId, { error: 'Choose a different subject to take instead', path: ['changedSubjectId'] });
export type SubjectChangeInput = z.infer<typeof subjectChangeSchema>;

export interface StudentLite {
  id: number;
  registerNo: string;
  admissionNo: string;
  name: string;
}

export interface RegisteredSubject {
  subject: RollSubject;
  kind: RegistrationKind;
  origin: RegistrationOrigin;
}

export interface SubjectChangeView {
  id: number;
  semesterNo: number;
  actual: RollSubject;
  changed: RollSubject;
  status: 'ACTIVE' | 'CANCELLED';
  remarks: string;
  createdAt: string;
  cancelledAt: string | null;
}

/** One student's whole view for an exam cycle: what they can register for, what they have, and their subject swaps. */
export interface StudentSubjectsView {
  student: StudentLite & { batchYear: number; branchId: number; branch: string; status: string };
  cycleId: number;
  semesterNo: number;
  /** True when a roll has been saved for this student's cycle, batch and branch. */
  rollExists: boolean;
  /** Subjects the student can be registered for in this cycle (their semester and regulation), in paper order. */
  candidates: RollSubject[];
  registrations: RegisteredSubject[];
  changes: SubjectChangeView[];
}

export interface StudentSubjectsList {
  filter: NominalRollFilter;
  batches: number[];
  students: StudentLite[];
  /** The first student of the list, so choosing a filter needs no second call. */
  selected: StudentSubjectsView | null;
}

export interface StudentSubjectsScreen extends StudentSubjectsList {
  cycles: CycleOption[];
  branches: BranchOption[];
}

/* ---------- Excel upload of arrear and improvement subjects ---------- */

export interface RollImportError {
  /** The row in the workbook (the header is row 1). */
  row: number;
  message: string;
}

export interface RollImportResult {
  /** True when the file was only checked. */
  dryRun: boolean;
  /** True when subjects were actually added to the roll. */
  committed: boolean;
  totalRows: number;
  /** Rows that are fine and, unless the file was only checked, were added. */
  validRows: number;
  /** Valid rows whose subject the student already had on the roll: left as they were. */
  alreadyRegistered: number;
  errors: RollImportError[];
}
