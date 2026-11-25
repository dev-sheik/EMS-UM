import { studentSemester } from '@ems/shared';
import type { PrismaService } from '../prisma/prisma.service.js';

const STUDENT = { id: true, name: true, registerNo: true, admissionNo: true, section: true, gender: true, branch: { select: { name: true } } } as const;

/**
 * Who sits an internal test paper: no nominal roll is needed, every student of the paper's branch who is studying
 * (not on a break or discontinued) and is in the paper's semester during the cycle writes it.
 */
export async function internalTestStudents(prisma: PrismaService, cycleId: number, subjectIds: number[]) {
  const [cycle, subjects] = await Promise.all([
    prisma.examCycle.findUnique({ where: { id: cycleId }, select: { year: true, semester: true } }),
    prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, branchId: true, semesterNo: true } }),
  ]);
  if (!cycle || subjects.length === 0) return [];
  const students = await prisma.student.findMany({
    where: { branchId: { in: [...new Set(subjects.map((s) => s.branchId))] }, status: 'ALIVE', academicYear: { lte: cycle.year } },
    select: { ...STUDENT, branchId: true, academicYear: true, semesterAdmitted: true },
  });
  return subjects.flatMap((subject) =>
    students
      .filter((s) => s.branchId === subject.branchId && studentSemester(cycle, s.academicYear, s.semesterAdmitted) === subject.semesterNo)
      .map((student) => ({ subjectId: subject.id, student })),
  );
}
