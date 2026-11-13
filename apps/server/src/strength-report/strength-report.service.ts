import { Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { sumStrength, type StrengthData, type StrengthRow, type StrengthScreen } from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Student strength: the students on the nominal rolls of an exam cycle, by programme and batch, split by gender. */
@Injectable()
export class StrengthReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  async screen(cycleId?: number): Promise<StrengthScreen> {
    const cycles = await this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] });
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    return { ...(await this.data(chosen?.id ?? null)), cycles: cycles.map(toCycleOption) };
  }

  async data(cycleId: number | null): Promise<StrengthData> {
    if (cycleId === null) return { cycleId, rows: [], totals: sumStrength([]) };
    const [counts, branches] = await Promise.all([
      this.prisma.$queryRaw<{ branchId: number; batchYear: number; gender: string | null; n: number }[]>(Prisma.sql`
        SELECT r."branchId" AS "branchId", r."batchYear" AS "batchYear", s.gender::text AS gender, COUNT(*)::int AS n
        FROM nominal_roll_students rs
        JOIN nominal_rolls r ON r.id = rs."rollId"
        JOIN students s ON s.id = rs."studentId"
        WHERE r."cycleId" = ${cycleId}
        GROUP BY r."branchId", r."batchYear", s.gender`),
      this.lookups.branches(),
    ]);
    const nameOf = new Map(branches.map((b) => [b.id, b.path === '' ? b.name : `${b.path} › ${b.name}`]));
    const order = new Map(branches.map((b, i) => [b.id, i]));
    const byKey = new Map<string, StrengthRow>();
    for (const c of counts) {
      const key = `${c.branchId}:${c.batchYear}`;
      const row = byKey.get(key) ?? { branchId: c.branchId, programme: nameOf.get(c.branchId) ?? String(c.branchId), batchYear: c.batchYear, male: 0, female: 0, notStated: 0, total: 0 };
      if (c.gender === 'MALE') row.male += c.n;
      else if (c.gender === 'FEMALE') row.female += c.n;
      else row.notStated += c.n;
      row.total += c.n;
      byKey.set(key, row);
    }
    const rows = [...byKey.values()].sort((a, b) => (order.get(a.branchId) ?? 0) - (order.get(b.branchId) ?? 0) || b.batchYear - a.batchYear);
    return { cycleId, rows, totals: sumStrength(rows) };
  }

  async export(cycleId: number): Promise<Buffer> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const { rows, totals } = await this.data(cycleId);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Student strength');
    sheet.addRow([`Student strength: ${cycle.name} ${cycle.year}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['S.No', 'Degree / Branch', 'Batch', 'M', 'F', 'Not stated', 'TOT']).font = { bold: true };
    rows.forEach((r, i) => sheet.addRow([i + 1, r.programme, r.batchYear, r.male, r.female, r.notStated, r.total]));
    sheet.addRow(['', 'Total', '', totals.male, totals.female, totals.notStated, totals.total]).font = { bold: true };
    [6, 54, 8, 8, 8, 12, 8].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
