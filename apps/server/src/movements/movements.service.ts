import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { MovementInput, MovementRecord, MovementStudent, StudentNode } from '@ems/shared';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));

export interface MovementsList {
  academicYear: number;
  branchId: number | null;
  students: StudentNode[];
}

export interface MovementsScreen extends MovementsList {
  branches: Awaited<ReturnType<LookupsService['branches']>>;
  years: number[];
  /** Regulations to choose from (Setup → Entity Setting). */
  regulations: number[];
}

@Injectable()
export class MovementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: filter choices and the students for the starting filter, in one response. */
  async screen(year?: number, branchId?: number): Promise<MovementsScreen> {
    const [branches, yearRows, regulations] = await Promise.all([
      this.lookups.branches(),
      // The batches and regulations kept under Setup → Entity Setting.
      this.lookups.batches(),
      this.lookups.regulations(),
    ]);
    const years = [...yearRows];
    const startYear = year ?? years[0] ?? new Date().getFullYear();
    if (!years.includes(startYear)) years.unshift(startYear);
    return { branches, years, regulations, ...(await this.list(startYear, branchId ?? branches[0]?.id)) };
  }

  async list(year?: number, branchId?: number): Promise<MovementsList> {
    const academicYear = year ?? new Date().getFullYear();
    if (branchId === undefined) return { academicYear, branchId: null, students: [] };
    const rows = await this.prisma.student.findMany({
      where: { academicYear, branchId },
      orderBy: [{ section: 'asc' }, { rollNo: 'asc' }, { admissionNo: 'asc' }],
    });
    return {
      academicYear,
      branchId,
      students: rows.map((r) => ({
        id: r.id,
        admissionNo: r.admissionNo,
        name: r.name,
        dateOfBirth: isoDate(r.dateOfBirth),
        gender: r.gender,
        registerNo: r.registerNo ?? '',
        section: r.section,
        status: r.status,
      })),
    };
  }

  /** A student with where they are now and every earlier transfer or rejoin. */
  async student(id: number): Promise<MovementStudent> {
    const row = await this.prisma.student.findUnique({
      where: { id },
      include: {
        branch: { select: { name: true } },
        movements: { include: { fromBranch: { select: { name: true } }, toBranch: { select: { name: true } } }, orderBy: [{ movedOn: 'desc' }, { id: 'desc' }] },
      },
    });
    if (!row) throw new NotFoundException('Student not found');
    return {
      id: row.id,
      admissionNo: row.admissionNo,
      name: row.name,
      dateOfBirth: isoDate(row.dateOfBirth),
      gender: row.gender,
      registerNo: row.registerNo ?? '',
      section: row.section,
      status: row.status,
      academicYear: row.academicYear,
      branchId: row.branchId,
      branch: row.branch.name,
      movements: row.movements.map(
        (m): MovementRecord => ({
          id: m.id,
          studentId: m.studentId,
          type: m.type,
          movedOn: isoDate(m.movedOn),
          fromAcademicYear: m.fromAcademicYear,
          fromBranchId: m.fromBranchId,
          fromBranch: m.fromBranch.name,
          toAcademicYear: m.toAcademicYear,
          toBranchId: m.toBranchId,
          toBranch: m.toBranch.name,
          semesterNo: m.semesterNo,
          regulation: m.regulation,
          reference: m.reference,
          remarks: m.remarks,
          createdAt: m.createdAt.toISOString(),
        }),
      ),
    };
  }

  /**
   * Records a transfer or rejoin and moves the student, in one transaction. A transfer is for a
   * student who is currently active; a rejoin is for one on a break or discontinued. Either way
   * the student ends up active in the new year and branch.
   */
  async record(studentId: number, input: MovementInput, actorId: number): Promise<MovementStudent> {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Student not found');
    const target = await this.prisma.programme.findUnique({ where: { id: input.toBranchId } });
    if (target?.kind !== 'BRANCH') throw new BadRequestException('Choose a branch');
    await this.lookups.assertBatch(input.toAcademicYear);
    await this.lookups.assertRegulation(input.regulation);

    if (input.type === 'TRANSFER') {
      if (student.status !== 'ALIVE') throw new BadRequestException('Only an active student can be transferred. Use Rejoin for a student on a break or discontinued.');
      if (student.academicYear === input.toAcademicYear && student.branchId === input.toBranchId) {
        throw new BadRequestException('The student is already in that academic year and branch.');
      }
    } else if (student.status === 'ALIVE') {
      throw new BadRequestException('Only a student on a break or discontinued can rejoin.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.studentMovement.create({
        data: {
          studentId,
          type: input.type,
          movedOn: new Date(`${input.movedOn}T00:00:00.000Z`),
          fromAcademicYear: student.academicYear,
          fromBranchId: student.branchId,
          toAcademicYear: input.toAcademicYear,
          toBranchId: input.toBranchId,
          semesterNo: input.semesterNo,
          regulation: input.regulation,
          reference: input.reference,
          remarks: input.remarks,
        },
      });
      await tx.student.update({
        where: { id: studentId },
        data: {
          academicYear: input.toAcademicYear,
          branchId: input.toBranchId,
          admissionMode: input.type,
          status: 'ALIVE',
          statusSemester: null,
          ...(input.semesterNo === null ? {} : { semesterAdmitted: input.semesterNo }),
          ...(input.regulation === '' ? {} : { regulation: input.regulation }),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: input.type === 'TRANSFER' ? 'STUDENT_TRANSFERRED' : 'STUDENT_REJOINED',
          entity: 'student',
          entityId: String(studentId),
          details: { from: { academicYear: student.academicYear, branchId: student.branchId }, to: { academicYear: input.toAcademicYear, branchId: input.toBranchId } },
        },
      });
    });
    return this.student(studentId);
  }
}
