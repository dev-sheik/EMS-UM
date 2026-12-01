import { z } from 'zod';
import type { ExamSession } from './exam-schedule.js';
import type { InternalTestRecord } from './internal-tests.js';
import type { CycleOption } from './nominal-roll.js';

/** A subject with a date and session in an internal test, and how its attendance stands. */
export interface TestAttendancePaper {
  subjectId: number;
  subjectCode: string;
  /** The subject code's question paper code (Exam Timetable → QP codes); empty when it has none yet. */
  qpCode: string;
  subjectName: string;
  branch: string;
  /** yyyy-mm-dd */
  examDate: string;
  session: ExamSession | null;
  registered: number;
  /** True once attendance has been saved for the subject. */
  taken: boolean;
  present: number;
  absent: number;
}

export interface TestAttendanceData {
  cycleId: number | null;
  testId: number | null;
  papers: TestAttendancePaper[];
}

export interface TestAttendanceScreen extends TestAttendanceData {
  cycles: CycleOption[];
  tests: InternalTestRecord[];
}

export interface TestAttendanceStudent {
  studentId: number;
  registerNo: string;
  name: string;
  /** Present unless the saved sheet says otherwise; everyone is present on a subject whose attendance is not taken yet. */
  present: boolean;
  /** The hall and seat from the saved seating plan; empty when there is no plan. */
  hallId: number | null;
  hallName: string;
  seatNo: number | null;
}

export interface TestAttendanceStudents {
  taken: boolean;
  students: TestAttendanceStudent[];
  /** The halls of the saved seating plan for the subject's session, in fill order. */
  halls: { id: number; name: string }[];
}

export const testAttendanceSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    testId: z.number({ error: 'Choose the test' }).int().positive(),
    subjectId: z.number({ error: 'Choose the subject' }).int().positive(),
    entries: z
      .array(z.object({ studentId: z.number().int().positive(), present: z.boolean() }))
      .min(1, { error: 'There is nothing to save' })
      .max(5000, { error: 'Up to 5000 students can be saved at once' }),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<number>();
    v.entries.forEach((e, i) => {
      if (seen.has(e.studentId)) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'A student is listed twice' });
      seen.add(e.studentId);
    });
  });
export type TestAttendanceSaveInput = z.infer<typeof testAttendanceSaveSchema>;
