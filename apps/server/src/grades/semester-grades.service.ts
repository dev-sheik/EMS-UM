import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { SemesterGradeScheme, SemesterGradeSchemeInput } from '@ems/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = { bands: { orderBy: { marksFrom: 'desc' as const } } } satisfies Prisma.SemesterGradeSchemeInclude;
type Row = Prisma.SemesterGradeSchemeGetPayload<{ include: typeof include }>;

const toScheme = (row: Row): SemesterGradeScheme => ({
  id: row.id,
  effectiveFrom: row.effectiveFrom,
  bands: row.bands.map((b) => ({
    marksFrom: b.marksFrom.toNumber(),
    marksTo: b.marksTo.toNumber(),
    classification: b.classification,
    grade: b.grade,
    gradePoint: b.gradePoint.toNumber(),
  })),
  updatedAt: row.updatedAt.toISOString(),
});

const bandData = (input: SemesterGradeSchemeInput) =>
  input.bands.map((b) => ({ marksFrom: b.marksFrom, marksTo: b.marksTo, classification: b.classification, grade: b.grade, gradePoint: b.gradePoint }));

@Injectable()
export class SemesterGradesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Few batches and few ranges each, so one call returns every scheme with its ranges. */
  async list(): Promise<SemesterGradeScheme[]> {
    const rows = await this.prisma.semesterGradeScheme.findMany({ include, orderBy: { effectiveFrom: 'desc' } });
    return rows.map(toScheme);
  }

  async create(input: SemesterGradeSchemeInput, actorId: number): Promise<SemesterGradeScheme> {
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.semesterGradeScheme.create({
          data: { effectiveFrom: input.effectiveFrom, bands: { create: bandData(input) } },
          include,
        });
        await tx.auditLog.create({ data: { userId: actorId, action: 'SEMESTER_GRADES_CREATED', entity: 'semester_grade_scheme', entityId: String(created.id), details: { effectiveFrom: input.effectiveFrom, ranges: input.bands.length } } });
        return created;
      }),
    );
    return toScheme(row);
  }

  async update(id: number, input: SemesterGradeSchemeInput, actorId: number): Promise<SemesterGradeScheme> {
    const existing = await this.prisma.semesterGradeScheme.findUnique({ where: { id }, include });
    if (!existing) throw new NotFoundException('Grade scheme not found');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.semesterGradeScheme.update({
          where: { id },
          data: { effectiveFrom: input.effectiveFrom, bands: { deleteMany: {}, create: bandData(input) } },
          include,
        });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'SEMESTER_GRADES_UPDATED', entity: 'semester_grade_scheme', entityId: String(id), details: { before: toScheme(existing), after: input } as unknown as Prisma.InputJsonValue },
        });
        return updated;
      }),
    );
    return toScheme(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.semesterGradeScheme.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Grade scheme not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.semesterGradeScheme.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'SEMESTER_GRADES_DELETED', entity: 'semester_grade_scheme', entityId: String(id), details: { effectiveFrom: existing.effectiveFrom } } });
    });
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('A scheme already exists for that batch.');
      throw error;
    }
  }
}
