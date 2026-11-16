import { z } from 'zod';
import type { ExamSession } from './exam-schedule.js';
import type { CycleOption } from './nominal-roll.js';

/** A question paper of the timetable with how its attendance stands. */
export interface AttendancePaper {
  qpCode: string;
  subjectCode: string;
  subjectName: string;
  /** Other subjects that share the paper's code. */
  alsoFor: string[];
  /** yyyy-mm-dd, or empty */
  examDate: string;
  session: ExamSession | null;
  registered: number;
  /** True once attendance has been saved for the paper. */
  taken: boolean;
  present: number;
  absent: number;
}

export interface AttendanceData {
  cycleId: number | null;
  papers: AttendancePaper[];
}

export interface AttendanceScreen extends AttendanceData {
  cycles: CycleOption[];
}

export interface AttendanceStudent {
  studentId: number;
  registerNo: string;
  name: string;
  /** Present unless the saved sheet says otherwise; everyone is present on a paper whose attendance is not taken yet. */
  present: boolean;
  /** The hall and seat from the saved seating plan; empty when there is no plan. */
  hallId: number | null;
  hallName: string;
  seatNo: number | null;
}

export interface AttendanceStudents {
  qpCode: string;
  taken: boolean;
  students: AttendanceStudent[];
  /** The halls of the saved seating plan for the paper's session, in fill order. */
  halls: { id: number; name: string }[];
}

export const attendanceSaveSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    qpCode: z.string().trim().min(1, { error: 'Choose the question paper' }).max(30),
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
export type AttendanceSaveInput = z.infer<typeof attendanceSaveSchema>;
