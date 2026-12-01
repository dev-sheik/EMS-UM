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

/**
 * Internal tests run within a semester, not in an end-semester or supplementary exam: their screens choose a year and semester.
 * Each semester is the regular (end-semester) cycle of it; supplementary cycles are left out. The starting choice is the
 * current cycle's semester. `isCurrent` is set on the semester of the current cycle, even when that cycle is a supplementary.
 */
export function semesterCycles<T extends ExamCycle>(all: T[], cycleId?: number | null): { cycles: T[]; chosen: T | undefined } {
  const current = all.find((c) => c.isCurrent);
  const cycles = all
    .filter((c) => c.term === 'END_SEMESTER')
    .map((c) => ({ ...c, isCurrent: current !== undefined && c.year === current.year && c.semester === current.semester }));
  const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
  return { cycles, chosen };
}

export const toRollSubject =(s: Subject): RollSubject => ({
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
