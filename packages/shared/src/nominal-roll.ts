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
  students: RollStudent[];
  /** Every subject mentioned by the students above (their candidates and anything extra, such as arrears). */
  subjects: RollSubject[];
}

export interface NominalRollScreen extends NominalRollData {
  cycles: CycleOption[];
  branches: BranchOption[];
}
