import type { CycleOption, RollSubject } from '@ems/shared';
import type { ExamCycle, Subject } from '../generated/prisma/client.js';

export const toCycleOption = (c: ExamCycle): CycleOption => ({
  id: c.id,
  year: c.year,
  semester: c.semester,
  term: c.term,
  name: c.name,
  isCurrent: c.isCurrent,
});

export const toRollSubject = (s: Subject): RollSubject => ({
  id: s.id,
  code: s.code,
  name: s.name,
  semesterNo: s.semesterNo,
  academicYear: s.academicYear,
  subjectType: s.subjectType,
  category: s.category,
  examFee: s.examFee === null ? null : s.examFee.toNumber(),
  arrearFee: s.arrearFee === null ? null : s.arrearFee.toNumber(),
});

/** Subjects with no regulation apply to everyone; otherwise it must match the student's (when the student has one). */
export const sameRegulation = (subject: string, student: string) => {
  const a = subject.trim().toLowerCase();
  const b = student.trim().toLowerCase();
  return a === '' || b === '' || a === b;
};
