import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CHILD_KIND,
  emptyLevelConfig,
  versionFor,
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
  versions: true,
} satisfies Prisma.ProgrammeInclude;

type Row = Prisma.ProgrammeGetPayload<{ include: typeof detailInclude }>;
type Version = Row['versions'][number];

/** Stored configuration may be partial after future changes, so fill gaps from the empty one. */
function readConfig(row: Version | null): LevelConfig {
  const base = emptyLevelConfig();
  if (!row) return base;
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

function toNode(row: {
  id: number;
  parentId: number | null;
  kind: ProgrammeKind;
  code: string;
  name: string;
  shortName: string;
  versions: { academicYear: number }[];
}): ProgrammeNode {
  return {
    id: row.id,
    parentId: row.parentId,
    kind: row.kind,
    code: row.code,
    name: row.name,
    shortName: row.shortName,
    versionYears: row.versions.map((v) => v.academicYear).sort((a, b) => a - b),
  };
}

function toDetail(row: Row, year: number): ProgrammeDetail {
  const path: ProgrammeDetail['path'] = [];
  for (let up = row.parent; up; up = 'parent' in up ? (up.parent as typeof up | null) : null) {
    path.unshift({ id: up.id, name: up.name });
  }
  const version = versionFor(row.versions, year);
  const changed = [row.updatedAt, ...(version ? [version.updatedAt] : [])].sort((a, b) => b.getTime() - a.getTime())[0] as Date;
  return {
    ...toNode(row),
    path,
    childCount: row._count.children,
    year,
    versionYear: version?.academicYear ?? null,
    config: readConfig(version),
    updatedAt: changed.toISOString(),
  };
}

/** The fields of a version. Valuation and term captions are not collected for now, so they are stored as null. */
function versionData(config: LevelConfig | null) {
  if (!config) return { years: null, semesters: null, needPartNumber: false, fees: Prisma.DbNull, valuation: Prisma.DbNull, termCaptions: Prisma.DbNull };
  return {
    years: config.years,
    semesters: config.semesters,
    needPartNumber: config.needPartNumber,
    fees: config.fees as unknown as Prisma.InputJsonValue,
    valuation: Prisma.DbNull,
    termCaptions: Prisma.DbNull,
  };
}

@Injectable()
export class ProgrammesService {
  constructor(private readonly prisma: PrismaService) {}

  /** First view: the whole (small) hierarchy plus one node's detail for one academic year, in a single response. */
  async screen(selectedId?: number, requestedYear?: number): Promise<ProgrammesScreen> {
    const rows = await this.prisma.programme.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { versions: { select: { academicYear: true } } },
    });
    const nodes = rows.map(toNode);
    const years = [...new Set(nodes.flatMap((n) => n.versionYears))].sort((a, b) => b - a);
    const year = requestedYear ?? years[0] ?? new Date().getFullYear();
    // Opens on the first level that already exists in that academic year.
    const level = nodes.find((n) => n.kind === 'LEVEL' && (n.versionYears[0] ?? year) <= year) ?? nodes.find((n) => n.kind === 'LEVEL');
    const id = selectedId ?? level?.id;
    const selected = id === undefined ? null : await this.find(id, year);
    return { nodes, years, year, selected };
  }

  async detail(id: number, year?: number): Promise<ProgrammeDetail> {
    const detail = await this.find(id, year);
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
          versions: { create: { academicYear: input.academicYear, ...versionData(input.config ?? emptyLevelConfig()) } },
        },
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_CREATED', entity: 'programme', entityId: String(row.id), details: { kind, code: input.code, name: input.name, academicYear: input.academicYear } },
      });
      return row;
    });
    return this.detail(created.id, input.academicYear);
  }

  /**
   * Saves the basic information, and the details for the academic year on screen: the version of that year is changed,
   * or created when the year had none (a new regulation). Years before and after keep their own details.
   */
  async update(id: number, input: ProgrammeUpdateInput, actorId: number): Promise<ProgrammeDetail> {
    const existing = await this.prisma.programme.findUnique({ where: { id }, include: { versions: true } });
    if (!existing) throw new NotFoundException('Programme not found');
    if (existing.code !== input.code) await this.assertCodeFree(existing.parentId, input.code, id);
    const had = existing.versions.some((v) => v.academicYear === input.academicYear);

    await this.prisma.$transaction(async (tx) => {
      await tx.programme.update({ where: { id }, data: { code: input.code, name: input.name, shortName: input.shortName } });
      const data = versionData(input.config ?? emptyLevelConfig());
      await tx.programmeVersion.upsert({
        where: { programmeId_academicYear: { programmeId: id, academicYear: input.academicYear } },
        create: { programmeId: id, academicYear: input.academicYear, ...data },
        update: data,
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: had ? 'PROGRAMME_UPDATED' : 'PROGRAMME_VERSION_ADDED',
          entity: 'programme',
          entityId: String(id),
          details: {
            before: { code: existing.code, name: existing.name, shortName: existing.shortName },
            after: { code: input.code, name: input.name, shortName: input.shortName },
            academicYear: input.academicYear,
          },
        },
      });
    });
    return this.detail(id, input.academicYear);
  }

  /** Removes one academic year's own details; that year then follows the previous version again. */
  async removeVersion(id: number, year: number, actorId: number): Promise<ProgrammeDetail> {
    const versions = await this.prisma.programmeVersion.findMany({ where: { programmeId: id } });
    if (!versions.some((v) => v.academicYear === year)) throw new NotFoundException('There are no details for that academic year');
    if (versions.length === 1) throw new ConflictException('A record needs details for at least one academic year. Delete the record instead.');
    await this.prisma.$transaction(async (tx) => {
      await tx.programmeVersion.delete({ where: { programmeId_academicYear: { programmeId: id, academicYear: year } } });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_VERSION_DELETED', entity: 'programme', entityId: String(id), details: { academicYear: year } },
      });
    });
    return this.detail(id, year);
  }

  /** Copies a node and all its yearly details under the same parent. Children are not copied. */
  async clone(id: number, actorId: number): Promise<ProgrammeDetail> {
    const source = await this.prisma.programme.findUnique({ where: { id }, include: { versions: true } });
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
          versions: {
            create: source.versions.map((v) => ({
              academicYear: v.academicYear,
              years: v.years,
              semesters: v.semesters,
              needPartNumber: v.needPartNumber,
              fees: (v.fees ?? Prisma.DbNull) as Prisma.InputJsonValue,
              valuation: (v.valuation ?? Prisma.DbNull) as Prisma.InputJsonValue,
              termCaptions: (v.termCaptions ?? Prisma.DbNull) as Prisma.InputJsonValue,
            })),
          },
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
   * The fee structure a batch follows: the nearest version of the branch (then its category, then its level) that sets
   * fees, taking the newest version not later than the batch's year. An older batch keeps the structure it joined under
   * when a newer one is added.
   */
  async feesForBatch(branchId: number, batchYear: number): Promise<{ academicYear: number; fees: LevelConfig['fees'] }> {
    const branch = await this.prisma.programme.findUnique({
      where: { id: branchId },
      include: { versions: true, parent: { include: { versions: true, parent: { include: { versions: true } } } } },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    const chain = [branch, branch.parent, branch.parent?.parent].filter((n): n is NonNullable<typeof n> => !!n);
    for (const node of chain) {
      // A batch older than every version still gets the earliest one rather than nothing.
      const sorted = [...node.versions].sort((a, b) => a.academicYear - b.academicYear);
      const version = versionFor(node.versions, batchYear) ?? sorted[0];
      if (version?.fees) {
        return { academicYear: version.academicYear, fees: { ...emptyLevelConfig().fees, ...(version.fees as Partial<LevelConfig['fees']>) } };
      }
    }
    return { academicYear: batchYear, fees: emptyLevelConfig().fees };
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

  private async find(id: number, year?: number): Promise<ProgrammeDetail | null> {
    const row = await this.prisma.programme.findUnique({ where: { id }, include: detailInclude });
    if (!row) return null;
    // Without a year the newest details are shown.
    const newest = row.versions.reduce((max, v) => Math.max(max, v.academicYear), 0);
    return toDetail(row, year ?? (newest || new Date().getFullYear()));
  }

  /** Codes are unique among siblings. Top-level codes are checked here because a database unique index ignores nulls. */
  private async assertCodeFree(parentId: number | null, code: string, exceptId?: number): Promise<void> {
    const clash = await this.prisma.programme.findFirst({
      where: { parentId, code, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw new ConflictException('That code is already used here.');
  }
}
