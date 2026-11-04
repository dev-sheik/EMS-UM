import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { NonLetterGradeInput, NonLetterGradeRecord } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class NonLetterGradesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The list is small, so one call returns every class with all its fields. */
  list(): Promise<NonLetterGradeRecord[]> {
    return this.prisma.nonLetterGradeClass.findMany({ orderBy: [{ code: 'asc' }] }).then((rows) => sortByCode(rows));
  }

  async create(input: NonLetterGradeInput, actorId: number): Promise<NonLetterGradeRecord> {
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const row = await tx.nonLetterGradeClass.create({ data: input });
        await tx.auditLog.create({ data: { userId: actorId, action: 'NON_LETTER_GRADE_CREATED', entity: 'non_letter_grade_class', entityId: String(row.id), details: { code: row.code } } });
        return row;
      }),
    );
  }

  async update(id: number, input: NonLetterGradeInput, actorId: number): Promise<NonLetterGradeRecord> {
    const existing = await this.prisma.nonLetterGradeClass.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Classification not found');
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const row = await tx.nonLetterGradeClass.update({ where: { id }, data: input });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'NON_LETTER_GRADE_UPDATED', entity: 'non_letter_grade_class', entityId: String(id), details: { before: existing, after: input } },
        });
        return row;
      }),
    );
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.nonLetterGradeClass.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Classification not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.nonLetterGradeClass.delete({ where: { id } });
        await tx.auditLog.create({ data: { userId: actorId, action: 'NON_LETTER_GRADE_DELETED', entity: 'non_letter_grade_class', entityId: String(id), details: { code: existing.code } } });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') throw new ConflictException('It is in use by other records and cannot be deleted.');
      throw error;
    }
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('That code is already used.');
      throw error;
    }
  }
}

/** Codes such as "1", "2", "10" sort as numbers; other codes follow alphabetically. */
function sortByCode<T extends { code: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}
