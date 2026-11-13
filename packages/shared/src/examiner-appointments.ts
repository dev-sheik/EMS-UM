import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ApplicationInstitution } from './exam-applications.js';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption, LookupOption, SubjectCategory } from './subjects.js';

export const EXAMINER_MODES = [
  { value: 'THEORY', label: 'Theory' },
  { value: 'PRACTICAL', label: 'Practical' },
  { value: 'COMBINED', label: 'Theory and practical' },
] as const;
export type ExaminerMode = (typeof EXAMINER_MODES)[number]['value'];

const optionalDate = z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real date' })]);

/** One examiner asked to value the answer scripts of one subject. */
export const examinerAppointmentSchema = z.object({
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  subjectId: z.number({ error: 'Choose the subject' }).int().positive(),
  mode: z.enum(['THEORY', 'PRACTICAL', 'COMBINED']),
  examinerId: z.number({ error: 'Choose the examiner' }).int().positive({ error: 'Choose the examiner' }),
  /** Left empty, the next number is made up when the appointment is saved. */
  refNo: z.string().trim().max(40, { error: 'The reference number can be up to 40 characters' }),
  letterDate: optionalDate,
  valuationDate: optionalDate,
  /** Left empty, the examiner gets every script of the subject. */
  scripts: z.number().int().min(1, { error: 'Scripts must be at least 1' }).max(100000).nullable(),
});
export type ExaminerAppointmentInput = z.infer<typeof examinerAppointmentSchema>;

export interface ExaminerAppointment extends ExaminerAppointmentInput {
  id: number;
  examinerName: string;
  examinerDesignation: string;
  /** The examiner's phone number; empty for users who may not see contact details. */
  contact: string;
}

export interface ExaminerSubject {
  subjectId: number;
  code: string;
  name: string;
  semesterNo: number;
  branchId: number;
  branch: string;
  boardId: number | null;
  board: string;
  category: SubjectCategory;
  /** Students registered for the subject in the cycle. */
  registered: number;
}

export interface ExaminerOption {
  id: number;
  name: string;
  designation: string;
  department: string;
  institution: string;
  valuationUg: boolean;
  valuationPg: boolean;
  practicalUg: boolean;
  practicalPg: boolean;
}

export interface ExaminerData {
  cycleId: number | null;
  subjects: ExaminerSubject[];
  appointments: ExaminerAppointment[];
  nextRefNo: string;
  contactHidden: boolean;
}

export interface ExaminerScreen extends ExaminerData {
  cycles: CycleOption[];
  branches: BranchOption[];
  boards: LookupOption[];
  examiners: ExaminerOption[];
}

/** Everything the examiner appointment letter prints. */
export interface ExaminerLetter {
  institution: ApplicationInstitution;
  refNo: string;
  letterDate: string;
  valuationDate: string;
  examiner: { name: string; designation: string; institution: string; department: string };
  examName: string;
  branch: string;
  regulation: string;
  subjectCode: string;
  subjectName: string;
  mode: ExaminerMode;
  scripts: number;
  remuneration: string;
}
