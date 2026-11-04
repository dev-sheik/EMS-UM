import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { FinalClassificationScheme, FinalClassificationSchemeInput } from '@ems/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = { bands: { orderBy: { cgpaFrom: 'desc' as const } } } satisfies Prisma.FinalClassificationSchemeInclude;
type Row = Prisma.FinalClassificationSchemeGetPayload<{ include: typeof include }>;

const toScheme = (row: Row): FinalClassificationScheme => ({
  id: row.id,
  effectiveFrom: row.effectiveFrom,
  bands: row.bands.map((b) => ({
    cgpaFrom: b.cgpaFrom.toNumber(),
    cgpaTo: b.cgpaTo.toNumber(),
    grade: b.grade,
    firstAttemptClassification: b.firstAttemptClassification,
    arrearClassification: b.arrearClassification,
    rejoinClassification: b.rejoinClassification,
  })),
  updatedAt: row.updatedAt.toISOString(),
});

const bandData = (input: FinalClassificationSchemeInput) =>
  input.bands.map((b) => ({
    cgpaFrom: b.cgpaFrom,
    cgpaTo: b.cgpaTo,
    grade: b.grade,
    firstAttemptClassification: b.firstAttemptClassification,
    arrearClassification: b.arrearClassification,
    rejoinClassification: b.rejoinClassification,
  }));

@Injectable()
export class FinalClassificationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Few batches and few ranges each, so one call returns every scheme with its ranges. */
  async list(): Promise<FinalClassificationScheme[]> {
    const rows = await this.prisma.finalClassificationScheme.findMany({ include, orderBy: { effectiveFrom: 'desc' } });
    return rows.map(toScheme);
  }

  async create(input: FinalClassificationSchemeInput, actorId: number): Promise<FinalClassificationScheme> {
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.finalClassificationScheme.create({
          data: { effectiveFrom: input.effectiveFrom, bands: { create: bandData(input) } },
          include,
        });
        await tx.auditLog.create({ data: { userId: actorId, action: 'FINAL_CLASSIFICATION_CREATED', entity: 'final_classification_scheme', entityId: String(created.id), details: { effectiveFrom: input.effectiveFrom, ranges: input.bands.length } } });
        return created;
      }),
    );
    return toScheme(row);
  }

  async update(id: number, input: FinalClassificationSchemeInput, actorId: number): Promise<FinalClassificationScheme> {
    const existing = await this.prisma.finalClassificationScheme.findUnique({ where: { id }, include });
    if (!existing) throw new NotFoundException('Classification scheme not found');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.finalClassificationScheme.update({
          where: { id },
          data: { effectiveFrom: input.effectiveFrom, bands: { deleteMany: {}, create: bandData(input) } },
          include,
        });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'FINAL_CLASSIFICATION_UPDATED', entity: 'final_classification_scheme', entityId: String(id), details: { before: toScheme(existing), after: input } as unknown as Prisma.InputJsonValue },
        });
        return updated;
      }),
    );
    return toScheme(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.finalClassificationScheme.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Classification scheme not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.finalClassificationScheme.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'FINAL_CLASSIFICATION_DELETED', entity: 'final_classification_scheme', entityId: String(id), details: { effectiveFrom: existing.effectiveFrom } } });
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
