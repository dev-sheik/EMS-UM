import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { programmeInBatch, type BranchOption, type LookupOption, type MasterEntry, type MastersScreen } from '@ems/shared';
import { canonicalBranches } from './branches.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MASTERS_SCREEN = 'Setup → Entity Setting';

/** "12 students, 40 subjects" from counts; zero counts are left out. */
const usage = (parts: [number, string, string][]): string =>
  parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(', ');

/**
 * Pick-lists shared by several screens: branches, batches, regulations, boards and departments. Batches, regulations,
 * boards and departments are kept under Setup → Entity Setting.
 */
@Injectable()
export class LookupsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every branch once, with where it sits, for example "Under Graduate › Engineering". */
  async branches(): Promise<BranchOption[]> {
    const [rows, batches] = await Promise.all([
      this.prisma.programme.findMany({
        select: { id: true, parentId: true, kind: true, code: true, name: true, versions: { select: { academicYear: true } } },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.batches(),
    ]);
    const nodes = rows.map((r) => ({ id: r.id, parentId: r.parentId, versionYears: r.versions.map((v) => v.academicYear) }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return canonicalBranches(rows).map((b) => ({
      id: b.id,
      name: b.name,
      path: b.ancestors.join(' › '),
      batches: batches.filter((y) => programmeInBatch(nodes, byId.get(b.id)!, y)),
    }));
  }

  /** The batches, newest first. Every batch / academic year dropdown lists these. */
  async batches(): Promise<number[]> {
    return (await this.prisma.batch.findMany({ select: { year: true }, orderBy: { year: 'desc' } })).map((b) => b.year);
  }

  /** The batches that have students in a branch, newest first (only batches in the list). */
  async branchBatches(branchId: number | null): Promise<number[]> {
    if (branchId === null) return [];
    const [all, rows] = await Promise.all([
      this.batches(),
      this.prisma.student.findMany({ where: { branchId }, distinct: ['academicYear'], select: { academicYear: true } }),
    ]);
    const used = new Set(rows.map((r) => r.academicYear));
    return all.filter((y) => used.has(y));
  }

  /** The regulations, newest first. Every regulation dropdown lists these. */
  async regulations(): Promise<number[]> {
    return (await this.prisma.regulation.findMany({ select: { year: true }, orderBy: { year: 'desc' } })).map((r) => r.year);
  }

  /** Refuses a batch that is not in the list. */
  async assertBatch(year: number): Promise<void> {
    if (!(await this.prisma.batch.findUnique({ where: { year } }))) {
      throw new BadRequestException(`Batch ${year} is not in the list of batches. Add it under ${MASTERS_SCREEN} first.`);
    }
  }

  /** Refuses a regulation that is not in the list. Blank (no regulation) is allowed. */
  async assertRegulation(value: string | number | null | undefined): Promise<void> {
    const text = String(value ?? '').trim();
    if (text === '') return;
    const year = Number(text);
    if (!/^\d{4}$/.test(text) || !(await this.prisma.regulation.findUnique({ where: { year } }))) {
      throw new BadRequestException(`Regulation "${text}" is not in the list of regulations. Choose one from the list, or add it under ${MASTERS_SCREEN} first.`);
    }
  }

  boards(): Promise<LookupOption[]> {
    return this.prisma.board.findMany({ orderBy: { name: 'asc' } });
  }

  departments(): Promise<LookupOption[]> {
    return this.prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  partOneOptions(): Promise<LookupOption[]> {
    return this.prisma.partOneOption.findMany({ orderBy: { name: 'asc' } });
  }

  addPartOne(name: string, actorId: number): Promise<LookupOption> {
    return this.add('partOne', name, actorId);
  }

  addBoard(name: string, actorId: number): Promise<LookupOption> {
    return this.add('board', name, actorId);
  }

  addDepartment(name: string, actorId: number): Promise<LookupOption> {
    return this.add('department', name, actorId);
  }

  /* ---------- Setup → Entity Setting ---------- */

  /** The four lists, each entry with where it is used. */
  async mastersScreen(): Promise<MastersScreen> {
    const [batches, regulations, boards, departments] = await Promise.all([
      this.prisma.batch.findMany({ orderBy: { year: 'desc' } }),
      this.prisma.regulation.findMany({ orderBy: { year: 'desc' } }),
      this.prisma.board.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { subjects: true, staff: true } } } }),
      this.prisma.department.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { subjects: true, staff: true } } } }),
    ]);
    const batchUse = await Promise.all(batches.map((b) => this.batchUse(b.year)));
    const regulationUse = await Promise.all(regulations.map((r) => this.regulationUse(r.year)));
    const named = (r: { id: number; name: string; _count: { subjects: number; staff: number } }): MasterEntry => ({
      id: r.id,
      value: r.name,
      usedBy: usage([[r._count.subjects, 'subject', 'subjects'], [r._count.staff, 'staff member', 'staff']]),
    });
    return {
      batches: batches.map((b, i) => ({ id: b.id, value: String(b.year), usedBy: batchUse[i] as string })),
      regulations: regulations.map((r, i) => ({ id: r.id, value: String(r.year), usedBy: regulationUse[i] as string })),
      boards: boards.map(named),
      departments: departments.map(named),
    };
  }

  async addYear(list: 'batches' | 'regulations', year: number, actorId: number): Promise<void> {
    const label = list === 'batches' ? 'batch' : 'regulation';
    const clash = list === 'batches' ? await this.prisma.batch.findUnique({ where: { year } }) : await this.prisma.regulation.findUnique({ where: { year } });
    if (clash) throw new ConflictException(`${year} is already in the list of ${list}.`);
    await this.prisma.$transaction(async (tx) => {
      const created = list === 'batches' ? await tx.batch.create({ data: { year } }) : await tx.regulation.create({ data: { year } });
      await tx.auditLog.create({ data: { userId: actorId, action: `${label.toUpperCase()}_CREATED`, entity: label, entityId: String(created.id), details: { year } } });
    });
  }

  async removeYear(list: 'batches' | 'regulations', id: number, actorId: number): Promise<void> {
    const label = list === 'batches' ? 'batch' : 'regulation';
    const row = list === 'batches' ? await this.prisma.batch.findUnique({ where: { id } }) : await this.prisma.regulation.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`That ${label} no longer exists.`);
    const used = list === 'batches' ? await this.batchUse(row.year) : await this.regulationUse(row.year);
    if (used) throw new ConflictException(`${label === 'batch' ? 'Batch' : 'Regulation'} ${row.year} cannot be deleted while it is in use (${used}).`);
    await this.prisma.$transaction(async (tx) => {
      if (list === 'batches') await tx.batch.delete({ where: { id } });
      else await tx.regulation.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: `${label.toUpperCase()}_DELETED`, entity: label, entityId: String(id), details: { year: row.year } } });
    });
  }

  async addName(list: 'boards' | 'departments', name: string, actorId: number): Promise<LookupOption> {
    return this.add(list === 'boards' ? 'board' : 'department', name, actorId);
  }

  async renameName(list: 'boards' | 'departments', id: number, name: string, actorId: number): Promise<void> {
    const label = list === 'boards' ? 'board' : 'department';
    const where = { name: { equals: name, mode: 'insensitive' as const }, NOT: { id } };
    const row = list === 'boards' ? await this.prisma.board.findUnique({ where: { id } }) : await this.prisma.department.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(`That ${label} no longer exists.`);
    const clash = list === 'boards' ? await this.prisma.board.findFirst({ where }) : await this.prisma.department.findFirst({ where });
    if (clash) throw new ConflictException(`That ${label} is already in the list.`);
    await this.prisma.$transaction(async (tx) => {
      if (list === 'boards') await tx.board.update({ where: { id }, data: { name } });
      else await tx.department.update({ where: { id }, data: { name } });
      await tx.auditLog.create({ data: { userId: actorId, action: `${label.toUpperCase()}_RENAMED`, entity: label, entityId: String(id), details: { before: row.name, after: name } } });
    });
  }

  async removeName(list: 'boards' | 'departments', id: number, actorId: number): Promise<void> {
    const label = list === 'boards' ? 'board' : 'department';
    const include = { _count: { select: { subjects: true, staff: true } } } as const;
    const row = list === 'boards' ? await this.prisma.board.findUnique({ where: { id }, include }) : await this.prisma.department.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException(`That ${label} no longer exists.`);
    const used = usage([[row._count.subjects, 'subject', 'subjects'], [row._count.staff, 'staff member', 'staff']]);
    if (used) throw new ConflictException(`"${row.name}" cannot be deleted while it is in use (${used}).`);
    await this.prisma.$transaction(async (tx) => {
      if (list === 'boards') await tx.board.delete({ where: { id } });
      else await tx.department.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: `${label.toUpperCase()}_DELETED`, entity: label, entityId: String(id), details: { name: row.name } } });
    });
  }

  /** Where a batch is used: students, subjects, programme details and nominal rolls of that year. */
  private async batchUse(year: number): Promise<string> {
    const [students, subjects, programmes, rolls] = await Promise.all([
      this.prisma.student.count({ where: { academicYear: year } }),
      this.prisma.subject.count({ where: { academicYear: year } }),
      this.prisma.programmeVersion.count({ where: { academicYear: year } }),
      this.prisma.nominalRoll.count({ where: { batchYear: year } }),
    ]);
    return usage([
      [students, 'student', 'students'],
      [subjects, 'subject', 'subjects'],
      [programmes, 'programme detail', 'programme details'],
      [rolls, 'nominal roll', 'nominal rolls'],
    ]);
  }

  /** Where a regulation is used: subjects and students that name it, and programme details that follow it. */
  private async regulationUse(year: number): Promise<string> {
    const text = String(year);
    const [subjects, students, programmes] = await Promise.all([
      this.prisma.subject.count({ where: { regulation: text } }),
      this.prisma.student.count({ where: { regulation: text } }),
      this.prisma.programmeVersion.count({ where: { regulationYear: year } }),
    ]);
    return usage([
      [subjects, 'subject', 'subjects'],
      [students, 'student', 'students'],
      [programmes, 'programme detail', 'programme details'],
    ]);
  }

  private async add(list: 'board' | 'department' | 'partOne', name: string, actorId: number): Promise<LookupOption> {
    const where = { name: { equals: name, mode: 'insensitive' as const } };
    const found = { select: { id: true } };
    let clash: { id: number } | null;
    if (list === 'board') clash = await this.prisma.board.findFirst({ where, ...found });
    else if (list === 'department') clash = await this.prisma.department.findFirst({ where, ...found });
    else clash = await this.prisma.partOneOption.findFirst({ where, ...found });
    if (clash) throw new ConflictException(`That ${list === 'partOne' ? 'Part I choice' : list} is already in the list.`);
    const row = await this.prisma.$transaction(async (tx) => {
      let created: { id: number; name: string };
      if (list === 'board') created = await tx.board.create({ data: { name } });
      else if (list === 'department') created = await tx.department.create({ data: { name } });
      else created = await tx.partOneOption.create({ data: { name } });
      await tx.auditLog.create({
        data: { userId: actorId, action: `${list === 'partOne' ? 'PART_ONE' : list.toUpperCase()}_CREATED`, entity: list, entityId: String(created.id), details: { name } },
      });
      return created;
    });
    return { id: row.id, name: row.name };
  }
}
