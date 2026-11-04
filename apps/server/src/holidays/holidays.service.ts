import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { HolidayInput, HolidayRecord, HolidaysList } from '@ems/shared';
import type { Holiday } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

const toRecord = (h: Holiday): HolidayRecord => ({
  id: h.id,
  date: isoDate(h.date),
  day: DAYS[h.date.getUTCDay()] ?? '',
  nature: h.nature,
  isFullDay: h.isFullDay,
  periods: [...h.periods].sort((a, b) => a - b),
});

/** A full-day holiday covers every period, so no periods are kept for it. */
const data = (input: HolidayInput) => ({
  date: toDate(input.date),
  nature: input.nature,
  isFullDay: input.isFullDay,
  periods: input.isFullDay ? [] : [...new Set(input.periods)].sort((a, b) => a - b),
});

@Injectable()
export class HolidaysService {
  constructor(private readonly prisma: PrismaService) {}

  /** One year at a time, in one call. */
  async list(year: number): Promise<HolidaysList> {
    const rows = await this.prisma.holiday.findMany({
      where: { date: { gte: toDate(`${year}-01-01`), lte: toDate(`${year}-12-31`) } },
      orderBy: { date: 'asc' },
    });
    return { year, holidays: rows.map(toRecord) };
  }

  async create(input: HolidayInput, actorId: number): Promise<HolidayRecord> {
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.holiday.create({ data: data(input) });
        await tx.auditLog.create({ data: { userId: actorId, action: 'HOLIDAY_CREATED', entity: 'holiday', entityId: String(created.id), details: { date: input.date, nature: input.nature } } });
        return created;
      }),
    );
    return toRecord(row);
  }

  async update(id: number, input: HolidayInput, actorId: number): Promise<HolidayRecord> {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Holiday not found');
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.holiday.update({ where: { id }, data: data(input) });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'HOLIDAY_UPDATED', entity: 'holiday', entityId: String(id), details: { before: { ...toRecord(existing) }, after: { ...input } } },
        });
        return updated;
      }),
    );
    return toRecord(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Holiday not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.holiday.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'HOLIDAY_DELETED', entity: 'holiday', entityId: String(id), details: { date: isoDate(existing.date), nature: existing.nature } } });
    });
  }

  /** Adds every Sunday of the year as a full-day holiday, skipping dates that already have one. */
  async addSundays(year: number, actorId: number): Promise<HolidaysList> {
    const sundays: Date[] = [];
    for (let d = toDate(`${year}-01-01`); d.getUTCFullYear() === year; d = new Date(d.getTime() + 86_400_000)) {
      if (d.getUTCDay() === 0) sundays.push(d);
    }
    await this.prisma.$transaction(async (tx) => {
      const created = await tx.holiday.createMany({
        data: sundays.map((date) => ({ date, nature: 'Sunday Holiday', isFullDay: true, periods: [] })),
        skipDuplicates: true,
      });
      await tx.auditLog.create({ data: { userId: actorId, action: 'HOLIDAY_SUNDAYS_ADDED', entity: 'holiday', entityId: String(year), details: { year, added: created.count } } });
    });
    return this.list(year);
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('That date already has a holiday. Edit it instead.');
      throw error;
    }
  }
}
