import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  InternalTestCreateInput,
  InternalTestFields,
  InternalTestRecord,
  InternalTestsScreen,
  InternalTestUpdateInput,
} from '@ems/shared';
import type { InternalTest } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const toDate = (value: string): Date | null => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));
const fromDate = (value: Date | null): string => (value === null ? '' : value.toISOString().slice(0, 10));

function fieldsData(f: InternalTestFields) {
  return {
    code: f.code,
    name: f.name,
    hasMark: f.hasMark,
    hasTqa: f.hasTqa,
    hasAttendance: f.hasAttendance,
    theoryTestMax: f.theoryTestMax,
    theoryTqaMax: f.theoryTqaMax,
    theoryHoursMark: f.theoryHoursMark,
    practicalTestMax: f.practicalTestMax,
    practicalTqaMax: f.practicalTqaMax,
    practicalHoursMark: f.practicalHoursMark,
    projectTestMax: f.projectTestMax,
    projectTqaMax: f.projectTqaMax,
    projectHoursMark: f.projectHoursMark,
    attendanceClosureDate: toDate(f.attendanceClosureDate),
    attendancePrescribedHours: f.attendancePrescribedHours,
    generalCode: f.generalCode,
    generalName: f.generalName,
  };
}

const toRecord = (r: InternalTest): InternalTestRecord => ({
  id: r.id,
  levelId: r.levelId,
  code: r.code,
  name: r.name,
  hasMark: r.hasMark,
  hasTqa: r.hasTqa,
  hasAttendance: r.hasAttendance,
  theoryTestMax: r.theoryTestMax,
  theoryTqaMax: r.theoryTqaMax,
  theoryHoursMark: r.theoryHoursMark,
  practicalTestMax: r.practicalTestMax,
  practicalTqaMax: r.practicalTqaMax,
  practicalHoursMark: r.practicalHoursMark,
  projectTestMax: r.projectTestMax,
  projectTqaMax: r.projectTqaMax,
  projectHoursMark: r.projectHoursMark,
  attendanceClosureDate: fromDate(r.attendanceClosureDate),
  attendancePrescribedHours: r.attendancePrescribedHours,
  generalCode: r.generalCode,
  generalName: r.generalName,
  updatedAt: r.updatedAt.toISOString(),
});

@Injectable()
export class InternalTestsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A handful of tests per programme category, so one call returns the categories and every test. */
  async screen(): Promise<InternalTestsScreen> {
    const [levels, tests] = await Promise.all([
      this.prisma.programme.findMany({ where: { kind: 'LEVEL' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, name: true } }),
      this.prisma.internalTest.findMany({ orderBy: [{ levelId: 'asc' }, { id: 'asc' }] }),
    ]);
    return { levels, tests: tests.map(toRecord) };
  }

  async create(input: InternalTestCreateInput, actorId: number): Promise<InternalTestRecord> {
    const level = await this.prisma.programme.findUnique({ where: { id: input.levelId } });
    if (level?.kind !== 'LEVEL') throw new BadRequestException('Choose a programme category');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.internalTest.create({ data: { levelId: input.levelId, ...fieldsData(input) } });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'INTERNAL_TEST_CREATED', entity: 'internal_test', entityId: String(created.id), details: { levelId: input.levelId, code: input.code } },
        });
        return created;
      }),
    );
    return toRecord(row);
  }

  async update(id: number, input: InternalTestUpdateInput, actorId: number): Promise<InternalTestRecord> {
    const existing = await this.prisma.internalTest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Internal test not found');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.internalTest.update({ where: { id }, data: fieldsData(input) });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'INTERNAL_TEST_UPDATED', entity: 'internal_test', entityId: String(id), details: { before: { code: existing.code, name: existing.name }, after: { code: input.code, name: input.name } } },
        });
        return updated;
      }),
    );
    return toRecord(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.internalTest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Internal test not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.internalTest.delete({ where: { id } });
        await tx.auditLog.create({ data: { userId: actorId, action: 'INTERNAL_TEST_DELETED', entity: 'internal_test', entityId: String(id), details: { code: existing.code } } });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') throw new ConflictException('Marks or attendance have been entered for this test, so it cannot be deleted.');
      throw error;
    }
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('That test code is already used in this programme category.');
      throw error;
    }
  }
}
