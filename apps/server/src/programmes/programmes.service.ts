import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CHILD_KIND,
  emptyLevelConfig,
  type LevelConfig,
  type ProgrammeCreateInput,
  type ProgrammeDetail,
  type ProgrammeKind,
  type ProgrammeNode,
  type ProgrammesScreen,
  type ProgrammeUpdateInput,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const detailInclude = {
  parent: { include: { parent: true } },
  _count: { select: { children: true } },
} satisfies Prisma.ProgrammeInclude;

type Row = Prisma.ProgrammeGetPayload<{ include: typeof detailInclude }>;

/** Stored configuration may be partial after future changes, so fill gaps from the empty one. */
function readConfig(row: Row): LevelConfig {
  const base = emptyLevelConfig();
  const stored = {
    fees: (row.fees ?? {}) as Partial<LevelConfig['fees']>,
    valuation: (row.valuation ?? {}) as Partial<LevelConfig['valuation']>,
    termCaptions: (row.termCaptions ?? {}) as Partial<LevelConfig['termCaptions']>,
  };
  return {
    years: row.years,
    semesters: row.semesters,
    needPartNumber: row.needPartNumber,
    fees: { ...base.fees, ...stored.fees },
    valuation: { ...base.valuation, ...stored.valuation },
    termCaptions: { ...base.termCaptions, ...stored.termCaptions },
  };
}

function toNode(row: { id: number; parentId: number | null; kind: ProgrammeKind; code: string; name: string; shortName: string; academicYear: number }): ProgrammeNode {
  return { id: row.id, parentId: row.parentId, kind: row.kind, code: row.code, name: row.name, shortName: row.shortName, academicYear: row.academicYear };
}

function toDetail(row: Row): ProgrammeDetail {
  const path: ProgrammeDetail['path'] = [];
  for (let up = row.parent; up; up = 'parent' in up ? (up.parent as typeof up | null) : null) {
    path.unshift({ id: up.id, name: up.name });
  }
  return {
    ...toNode(row),
    path,
    childCount: row._count.children,
    config: readConfig(row),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function configData(config: LevelConfig | null) {
  if (!config) return { years: null, semesters: null, needPartNumber: false, fees: undefined, valuation: undefined, termCaptions: undefined };
  return {
    years: config.years,
    semesters: config.semesters,
    needPartNumber: config.needPartNumber,
    fees: config.fees as unknown as Prisma.InputJsonValue,
    // Not collected for now: kept as null (the columns stay).
    valuation: Prisma.DbNull,
    termCaptions: Prisma.DbNull,
  };
}

@Injectable()
export class ProgrammesService {
  constructor(private readonly prisma: PrismaService) {}

  /** First view: the whole (small) hierarchy plus one node's detail, in a single response. */
  async screen(selectedId?: number): Promise<ProgrammesScreen> {
    const rows = await this.prisma.programme.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, parentId: true, kind: true, code: true, name: true, shortName: true, academicYear: true },
    });
    const nodes = rows.map(toNode);
    // Opens on the newest academic year's level unless a node was asked for.
    const latestLevel = nodes.filter((n) => n.kind === 'LEVEL').sort((a, b) => b.academicYear - a.academicYear)[0];
    const id = selectedId ?? latestLevel?.id;
    const selected = id === undefined ? null : await this.find(id);
    return { nodes, selected };
  }

  async detail(id: number): Promise<ProgrammeDetail> {
    const detail = await this.find(id);
    if (!detail) throw new NotFoundException('Programme not found');
    return detail;
  }

  async create(input: ProgrammeCreateInput, actorId: number): Promise<ProgrammeDetail> {
    let kind: ProgrammeKind = 'LEVEL';
    if (input.parentId !== null) {
      const parent = await this.prisma.programme.findUnique({ where: { id: input.parentId } });
      if (!parent) throw new BadRequestException('The parent does not exist');
      const child = CHILD_KIND[parent.kind];
      if (!child) throw new BadRequestException('A branch cannot have anything under it');
      kind = child;
    }
    await this.assertCodeFree(input.parentId, input.code, input.academicYear);

    const last = await this.prisma.programme.findFirst({
      where: { parentId: input.parentId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.programme.create({
        data: {
          parentId: input.parentId,
          kind,
          code: input.code,
          name: input.name,
          shortName: input.shortName,
          academicYear: input.academicYear,
          sortOrder: (last?.sortOrder ?? 0) + 1,
          ...configData(input.config ?? emptyLevelConfig()),
        },
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_CREATED', entity: 'programme', entityId: String(row.id), details: { kind, code: input.code, name: input.name } },
      });
      return row;
    });
    return this.detail(created.id);
  }

  async update(id: number, input: ProgrammeUpdateInput, actorId: number): Promise<ProgrammeDetail> {
    const existing = await this.prisma.programme.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Programme not found');
    if (existing.code !== input.code || existing.academicYear !== input.academicYear) {
      await this.assertCodeFree(existing.parentId, input.code, input.academicYear, id);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.programme.update({
        where: { id },
        data: {
          code: input.code,
          name: input.name,
          shortName: input.shortName,
          academicYear: input.academicYear,
          ...configData(input.config ?? emptyLevelConfig()),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PROGRAMME_UPDATED',
          entity: 'programme',
          entityId: String(id),
          details: {
            before: { code: existing.code, name: existing.name, shortName: existing.shortName, academicYear: existing.academicYear },
            after: { code: input.code, name: input.name, shortName: input.shortName, academicYear: input.academicYear },
            configChanged: true,
          },
        },
      });
    });
    return this.detail(id);
  }

  /** Copies a node and its configuration under the same parent. Children are not copied. */
  async clone(id: number, actorId: number): Promise<ProgrammeDetail> {
    const source = await this.prisma.programme.findUnique({ where: { id } });
    if (!source) throw new NotFoundException('Programme not found');

    let code = `${source.code}-COPY`;
    for (let n = 2; await this.prisma.programme.findFirst({ where: { parentId: source.parentId, code, academicYear: source.academicYear } }); n++) {
      code = `${source.code}-COPY${n}`;
    }
    const last = await this.prisma.programme.findFirst({
      where: { parentId: source.parentId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    const copy = await this.prisma.$transaction(async (tx) => {
      const row = await tx.programme.create({
        data: {
          parentId: source.parentId,
          kind: source.kind,
          code,
          name: `${source.name} (copy)`,
          shortName: source.shortName,
          academicYear: source.academicYear,
          sortOrder: (last?.sortOrder ?? 0) + 1,
          years: source.years,
          semesters: source.semesters,
          needPartNumber: source.needPartNumber,
          fees: (source.fees ?? undefined) as Prisma.InputJsonValue | undefined,
          valuation: (source.valuation ?? undefined) as Prisma.InputJsonValue | undefined,
          termCaptions: (source.termCaptions ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_CLONED', entity: 'programme', entityId: String(row.id), details: { from: id, code } },
      });
      return row;
    });
    return this.detail(copy.id);
  }

  /**
   * Creates, under a node, everything that sat directly under the same node in the nearest earlier academic year
   * (a level gets that year's categories, a category gets its branches). The new ones take this node's configuration,
   * including the fees set on it for the new academic year. Codes it already has are left alone.
   */
  async copyChildren(id: number, actorId: number): Promise<{ created: number; skipped: number }> {
    const target = await this.prisma.programme.findUnique({ where: { id }, include: { parent: true } });
    if (!target) throw new NotFoundException('Programme not found');
    const childKind = CHILD_KIND[target.kind];
    if (!childKind) throw new BadRequestException('A branch cannot have anything under it');
    const source = await this.previousVersion(target);
    if (!source) throw new BadRequestException('There is no earlier academic year of this record with anything under it to copy.');

    const [children, existing] = await Promise.all([
      this.prisma.programme.findMany({ where: { parentId: source.id }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      this.prisma.programme.findMany({ where: { parentId: id }, select: { code: true, sortOrder: true } }),
    ]);
    const have = new Set(existing.map((e) => e.code));
    const fresh = children.filter((c) => !have.has(c.code));
    let order = Math.max(0, ...existing.map((e) => e.sortOrder));
    const settings = configData(readConfig(await this.prisma.programme.findUniqueOrThrow({ where: { id }, include: detailInclude })));
    await this.prisma.$transaction(async (tx) => {
      for (const child of fresh) {
        await tx.programme.create({
          data: {
            parentId: id,
            kind: childKind,
            code: child.code,
            name: child.name,
            shortName: child.shortName,
            academicYear: target.academicYear,
            sortOrder: ++order,
            ...settings,
          },
        });
      }
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_CHILDREN_COPIED', entity: 'programme', entityId: String(id), details: { from: source.id, created: fresh.length, skipped: children.length - fresh.length } },
      });
    });
    return { created: fresh.length, skipped: children.length - fresh.length };
  }

  /**
   * The fee structure a batch follows: that of the record for the same programme / category / branch in the newest
   * academic year that is not later than the batch. An older batch keeps the structure it joined under when a newer one is made.
   */
  async feesForBatch(branchId: number, batchYear: number): Promise<{ academicYear: number; fees: LevelConfig['fees'] }> {
    const branch = await this.prisma.programme.findUnique({ where: { id: branchId }, include: { parent: { include: { parent: true } } } });
    if (!branch) throw new NotFoundException('Branch not found');
    const lineage: Prisma.ProgrammeWhereInput = {
      kind: branch.kind,
      code: branch.code,
      academicYear: { lte: batchYear },
      ...(branch.parent
        ? { parent: { code: branch.parent.code, ...(branch.parent.parent ? { parent: { code: branch.parent.parent.code } } : {}) } }
        : { parentId: null }),
    };
    const chosen =
      (await this.prisma.programme.findFirst({ where: lineage, orderBy: { academicYear: 'desc' }, include: { parent: { include: { parent: true } } } })) ?? branch;
    // The nearest node (itself, its category, its level) that sets fees.
    for (let node: { fees: unknown; parent?: unknown } | null = chosen; node; node = (node.parent as typeof node) ?? null) {
      if (node.fees) return { academicYear: chosen.academicYear, fees: { ...emptyLevelConfig().fees, ...(node.fees as Partial<LevelConfig['fees']>) } };
    }
    return { academicYear: chosen.academicYear, fees: emptyLevelConfig().fees };
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.programme.findUnique({ where: { id }, include: { _count: { select: { children: true } } } });
    if (!existing) throw new NotFoundException('Programme not found');
    if (existing._count.children > 0) {
      throw new ConflictException('Remove what is under it first: this one still has categories or branches.');
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.programme.delete({ where: { id } });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'PROGRAMME_DELETED', entity: 'programme', entityId: String(id), details: { code: existing.code, name: existing.name } },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') {
        throw new ConflictException('It is in use by other records and cannot be deleted.');
      }
      throw error;
    }
  }

  /* ---------- helpers ---------- */

  /** The record for the same place in the nearest earlier academic year that has something under it. */
  private async previousVersion(target: { id: number; kind: ProgrammeKind; code: string; academicYear: number; parent: { code: string } | null }) {
    const candidates = await this.prisma.programme.findMany({
      where: {
        kind: target.kind,
        code: target.code,
        id: { not: target.id },
        academicYear: { lt: target.academicYear },
        ...(target.parent ? { parent: { code: target.parent.code } } : { parentId: null }),
      },
      include: { _count: { select: { children: true } } },
      orderBy: { academicYear: 'desc' },
    });
    return candidates.find((c) => c._count.children > 0) ?? null;
  }

  private async find(id: number): Promise<ProgrammeDetail | null> {
    const row = await this.prisma.programme.findUnique({ where: { id }, include: detailInclude });
    return row ? toDetail(row) : null;
  }

  /** Codes are unique among siblings of the same academic year. Top-level codes are checked here because a database unique index ignores nulls. */
  private async assertCodeFree(parentId: number | null, code: string, academicYear: number, exceptId?: number): Promise<void> {
    const clash = await this.prisma.programme.findFirst({
      where: { parentId, code, academicYear, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw new ConflictException('That code is already used here for this academic year.');
  }
}
