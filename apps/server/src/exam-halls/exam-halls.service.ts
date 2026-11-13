import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizeDamagedSeats, type ExamHallInput, type ExamHallRecord, type SeatPosition } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** The database keeps damaged seats as JSON; read it back as grid positions. */
const positionsOf = (value: unknown): SeatPosition[] => (Array.isArray(value) ? (value as SeatPosition[]) : []);

type HallRow = Omit<ExamHallRecord, 'damagedSeats'> & { damagedSeats: unknown };

const toRecord = (r: HallRow): ExamHallRecord => ({
  id: r.id,
  name: r.name,
  rowCount: r.rowCount,
  columnCount: r.columnCount,
  numberingOrder: r.numberingOrder,
  direction: r.direction,
  occupants: r.occupants,
  damagedSeats: normalizeDamagedSeats(positionsOf(r.damagedSeats), r),
});

@Injectable()
export class ExamHallsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A college has a few dozen halls at most, so one call returns all of them. */
  async list(): Promise<ExamHallRecord[]> {
    const rows = await this.prisma.examHall.findMany();
    return rows.map(toRecord).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  async create(input: ExamHallInput, actorId: number): Promise<ExamHallRecord> {
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.examHall.create({ data: input });
        await tx.auditLog.create({ data: { userId: actorId, action: 'EXAM_HALL_CREATED', entity: 'exam_hall', entityId: String(created.id), details: { name: input.name } } });
        return created;
      }),
    );
    return toRecord(row);
  }

  async update(id: number, input: ExamHallInput, actorId: number): Promise<ExamHallRecord> {
    const existing = await this.prisma.examHall.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Hall not found');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.examHall.update({ where: { id }, data: input });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'EXAM_HALL_UPDATED', entity: 'exam_hall', entityId: String(id), details: { before: { ...toRecord(existing) }, after: { ...input } } },
        });
        return updated;
      }),
    );
    return toRecord(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.examHall.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Hall not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.examHall.delete({ where: { id } });
        await tx.auditLog.create({ data: { userId: actorId, action: 'EXAM_HALL_DELETED', entity: 'exam_hall', entityId: String(id), details: { name: existing.name } } });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') throw new ConflictException('This hall is used by seating plans and cannot be deleted.');
      throw error;
    }
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('A hall with that name already exists.');
      throw error;
    }
  }
}
