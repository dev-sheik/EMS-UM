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
import type { Prisma } from '../generated/prisma/client.js';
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

function toNode(row: { id: number; parentId: number | null; kind: ProgrammeKind; code: string; name: string; shortName: string }): ProgrammeNode {
  return { id: row.id, parentId: row.parentId, kind: row.kind, code: row.code, name: row.name, shortName: row.shortName };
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
    config: row.kind === 'LEVEL' ? readConfig(row) : null,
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
    valuation: config.valuation as unknown as Prisma.InputJsonValue,
    termCaptions: config.termCaptions as unknown as Prisma.InputJsonValue,
  };
}

@Injectable()
export class ProgrammesService {
  constructor(private readonly prisma: PrismaService) {}

  /** First view: the whole (small) hierarchy plus one node's detail, in a single response. */
  async screen(selectedId?: number): Promise<ProgrammesScreen> {
    const rows = await this.prisma.programme.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, parentId: true, kind: true, code: true, name: true, shortName: true },
    });
    const nodes = rows.map(toNode);
    const id = selectedId ?? nodes.find((n) => n.kind === 'LEVEL')?.id;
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
    if (kind !== 'LEVEL' && input.config) {
      throw new BadRequestException('Only a level has fees, a valuation scheme and term captions');
    }
    await this.assertCodeFree(input.parentId, input.code);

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
          sortOrder: (last?.sortOrder ?? 0) + 1,
          ...configData(kind === 'LEVEL' ? (input.config ?? emptyLevelConfig()) : null),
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
    if (existing.kind !== 'LEVEL' && input.config) {
      throw new BadRequestException('Only a level has fees, a valuation scheme and term captions');
    }
    if (existing.code !== input.code) await this.assertCodeFree(existing.parentId, input.code);

    await this.prisma.$transaction(async (tx) => {
      await tx.programme.update({
        where: { id },
        data: {
          code: input.code,
          name: input.name,
          shortName: input.shortName,
          ...(existing.kind === 'LEVEL' ? configData(input.config ?? emptyLevelConfig()) : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PROGRAMME_UPDATED',
          entity: 'programme',
          entityId: String(id),
          details: {
            before: { code: existing.code, name: existing.name, shortName: existing.shortName },
            after: { code: input.code, name: input.name, shortName: input.shortName },
            configChanged: existing.kind === 'LEVEL',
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
    for (let n = 2; await this.prisma.programme.findFirst({ where: { parentId: source.parentId, code } }); n++) {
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

  private async find(id: number): Promise<ProgrammeDetail | null> {
    const row = await this.prisma.programme.findUnique({ where: { id }, include: detailInclude });
    return row ? toDetail(row) : null;
  }

  /** Codes are unique among siblings. Top-level codes are checked here because a database unique index ignores nulls. */
  private async assertCodeFree(parentId: number | null, code: string): Promise<void> {
    const clash = await this.prisma.programme.findFirst({ where: { parentId, code }, select: { id: true } });
    if (clash) throw new ConflictException('That code is already used here.');
  }
}
