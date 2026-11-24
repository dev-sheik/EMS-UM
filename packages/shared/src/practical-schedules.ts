import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ApplicationInstitution } from './exam-applications.js';
import type { ExamSession } from './exam-schedule.js';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption } from './subjects.js';

const time = z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Enter the time as hh:mm, for example 09:30' })]);

/** One practical exam sitting. */
export const practicalScheduleSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    subjectId: z.number({ error: 'Choose the course' }).int().positive({ error: 'Choose the course' }),
    batchYear: z.number({ error: 'Choose the batch' }).int().positive({ error: 'Choose the batch' }),
    /** Empty means every section. */
    section: z.string().trim().max(20, { error: 'The section can be up to 20 characters' }),
    examDate: z.string().refine(isRealIsoDate, { error: 'Choose the date of the practical exam' }),
    session: z.enum(['FORENOON', 'AFTERNOON'], { error: 'Choose the session' }),
    fromTime: time,
    toTime: time,
    venue: z.string().trim().max(100, { error: 'The venue can be up to 100 characters' }),
    regFrom: z.string().trim().max(30, { error: 'A register number can be up to 30 characters' }),
    regTo: z.string().trim().max(30, { error: 'A register number can be up to 30 characters' }),
    internalExaminerId: z.number().int().positive().nullable(),
    externalExaminerId: z.number().int().positive().nullable(),
    /** Left empty, the students in the section and register number range are counted when the sitting is saved. */
    strength: z.number().int().min(0).max(100000).nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.regFrom !== '' && v.regTo !== '' && v.regFrom > v.regTo) {
      ctx.addIssue({ code: 'custom', path: ['regTo'], message: 'The last register number cannot come before the first' });
    }
    if (v.fromTime !== '' && v.toTime !== '' && v.toTime <= v.fromTime) {
      ctx.addIssue({ code: 'custom', path: ['toTime'], message: 'The session must end after it starts' });
    }
    if (v.internalExaminerId !== null && v.internalExaminerId === v.externalExaminerId) {
      ctx.addIssue({ code: 'custom', path: ['externalExaminerId'], message: 'The internal and external examiners must be different people' });
    }
  });
export type PracticalScheduleInput = z.infer<typeof practicalScheduleSchema>;

export interface PracticalSchedule extends Omit<PracticalScheduleInput, 'strength'> {
  id: number;
  strength: number;
  subjectCode: string;
  subjectName: string;
  branchId: number;
  branch: string;
  department: string;
  internalName: string;
  externalName: string;
}

/** A practical course students registered for in the cycle. */
export interface PracticalSubject {
  subjectId: number;
  code: string;
  name: string;
  semesterNo: number;
  /** The batch (admission year) the course belongs to. */
  batchYear: number;
  branchId: number;
  branch: string;
  department: string;
  departmentId: number | null;
}

export interface StaffPick {
  id: number;
  name: string;
  designation: string;
  category: string;
  departmentId: number | null;
}

export interface PracticalData {
  cycleId: number | null;
  schedules: PracticalSchedule[];
  subjects: PracticalSubject[];
}

export interface PracticalScreen extends PracticalData {
  cycles: CycleOption[];
  branches: BranchOption[];
  staff: StaffPick[];
  /** Admission years of the students, newest first. */
  batches: number[];
  sections: string[];
}

/** What the cover sheets print besides each sitting. */
export interface PracticalCoverSetup {
  institution: ApplicationInstitution;
  examName: string;
}

export const sessionLabel = (s: ExamSession) => (s === 'FORENOON' ? 'FN' : 'AN');

/**
 * Whether two sittings of the same course and batch could give the same student two sittings: their sections overlap
 * (an empty section is every section) and so do their register number ranges (an empty end is unbounded).
 */
export function sittingsOverlap(
  a: { section: string; regFrom: string; regTo: string },
  b: { section: string; regFrom: string; regTo: string },
): boolean {
  if (a.section !== '' && b.section !== '' && a.section.toLowerCase() !== b.section.toLowerCase()) return false;
  const aEndsBefore = a.regTo !== '' && b.regFrom !== '' && a.regTo < b.regFrom;
  const bEndsBefore = b.regTo !== '' && a.regFrom !== '' && b.regTo < a.regFrom;
  return !aEndsBefore && !bEndsBefore;
}
