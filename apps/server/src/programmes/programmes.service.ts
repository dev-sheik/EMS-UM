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
import { LookupsService } from '../lookups/lookups.service.js';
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
  versions: { academicYear: number; regulationYear: number | null }[];
}): ProgrammeNode {
  return {
    id: row.id,
    parentId: row.parentId,
    kind: row.kind,
    code: row.code,
    name: row.name,
    shortName: row.shortName,
    versionYears: row.versions.map((v) => v.academicYear).sort((a, b) => a - b),
    regulationByYear: Object.fromEntries(row.versions.map((v) => [String(v.academicYear), v.regulationYear ?? v.academicYear])),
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
    regulationYear: version ? (version.regulationYear ?? version.academicYear) : null,
    config: readConfig(version),
    updatedAt: changed.toISOString(),
  };
}

/** The fields of a version. Valuation and term captions are not collected for now, so they are stored as null. */
function versionData(config: LevelConfig | null) {
  if (!config) return { years: null, semesters: null, needPartNumber: null, fees: Prisma.DbNull, valuation: Prisma.DbNull, termCaptions: Prisma.DbNull };
  return {
    years: config.years,
    semesters: config.semesters,
    needPartNumber: config.needPartNumber ?? null,
    fees: config.fees as unknown as Prisma.InputJsonValue,
    valuation: Prisma.DbNull,
    termCaptions: Prisma.DbNull,
  };
}

@Injectable()
export class ProgrammesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: the whole (small) hierarchy plus one node's detail for one academic year, in a single response. */
  async screen(selectedId?: number, requestedYear?: number): Promise<ProgrammesScreen> {
    const rows = await this.prisma.programme.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { versions: { select: { academicYear: true, regulationYear: true } } },
    });
    const nodes = rows.map(toNode);
    // The batches and regulations kept under Setup → Entity Setting.
    const [years, regulations] = await Promise.all([this.lookups.batches(), this.lookups.regulations()]);
    const year = requestedYear ?? years[0] ?? new Date().getFullYear();
    // Opens on the first level that already exists in that academic year.
    const level = nodes.find((n) => n.kind === 'LEVEL' && n.versionYears.includes(year)) ?? nodes.find((n) => n.kind === 'LEVEL');
    const id = selectedId ?? level?.id;
    const selected = id === undefined ? null : await this.find(id, year);
    return { nodes, years, regulations, year, selected };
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
    await this.lookups.assertBatch(input.academicYear);
    // A new record may follow an earlier regulation than its own batch year (the year it starts from is only a label).
    const followed = input.regulationYear;
    if (followed !== undefined && followed > input.academicYear) {
      throw new BadRequestException(`A batch cannot be under a regulation that starts later (${followed}).`);
    }
    const regulationLabel = followed === undefined || followed === input.academicYear ? {} : { regulationYear: followed };
    if (followed !== undefined && followed !== input.academicYear) await this.lookups.assertRegulation(followed);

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
          versions: { create: { academicYear: input.academicYear, ...regulationLabel, ...versionData(input.config ?? emptyLevelConfig()) } },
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
    const target = input.academicYear;
    const source = input.fromYear ?? target;
    const had = existing.versions.some((v) => v.academicYear === target);
    // The year field was edited: the details opened under `source` move to `target`.
    const moving = source !== target && existing.versions.some((v) => v.academicYear === source);
    if (moving && had) throw new ConflictException(`This record already has details for ${target}. Choose another year, or remove those details first.`);

    // The regulation the batch is under is a label: every batch keeps its own details, and saving one never changes another.
    const sent = input.regulationYear;
    if (sent !== undefined && sent > target) throw new BadRequestException(`A batch cannot be under a regulation that starts later (${sent}).`);
    const regulationYear = sent === undefined ? undefined : sent === target ? null : sent;
    if (target !== source || !had) await this.lookups.assertBatch(target);
    // A regulation saved before the list existed is kept as it is; a changed one must come from the list.
    const stored = existing.versions.find((v) => v.academicYear === source)?.regulationYear ?? null;
    if (regulationYear !== undefined && regulationYear !== null && regulationYear !== stored) await this.lookups.assertRegulation(regulationYear);

    await this.prisma.$transaction(async (tx) => {
      await tx.programme.update({ where: { id }, data: { code: input.code, name: input.name, shortName: input.shortName } });
      const data = versionData(input.config ?? emptyLevelConfig());
      const label = regulationYear === undefined ? {} : { regulationYear };
      if (moving) {
        await tx.programmeVersion.update({
          where: { programmeId_academicYear: { programmeId: id, academicYear: source } },
          data: { academicYear: target, ...label, ...data },
        });
      } else {
        await tx.programmeVersion.upsert({
          where: { programmeId_academicYear: { programmeId: id, academicYear: target } },
          create: { programmeId: id, academicYear: target, ...label, ...data },
          update: { ...label, ...data },
        });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: moving ? 'PROGRAMME_YEAR_CHANGED' : had ? 'PROGRAMME_UPDATED' : 'PROGRAMME_VERSION_ADDED',
          entity: 'programme',
          entityId: String(id),
          details: {
            before: { code: existing.code, name: existing.name, shortName: existing.shortName },
            after: { code: input.code, name: input.name, shortName: input.shortName },
            academicYear: target,
            ...(moving ? { fromYear: source } : {}),
          },
        },
      });
    });
    return this.detail(id, target);
  }

  /**
   * Removes one academic year's regulation: the record's own details for that year and those of everything under it
   * (a level's categories and branches). The year then follows the previous version again. Something under it that
   * exists only from that year (it was created with the regulation) is deleted with it, unless students, subjects or
   * other records use it, in which case nothing is removed and what uses it is named.
   */
  async removeVersion(id: number, year: number, actorId: number): Promise<ProgrammeDetail> {
    const versions = await this.prisma.programmeVersion.findMany({ where: { programmeId: id } });
    if (!versions.some((v) => v.academicYear === year)) throw new NotFoundException('There are no details for that academic year');
    if (versions.length === 1) throw new ConflictException('A record needs details for at least one academic year. Delete the record instead.');

    // Everything under the record, breadth first.
    const below: number[] = [];
    for (let level = [id]; level.length > 0; ) {
      const next = await this.prisma.programme.findMany({ where: { parentId: { in: level } }, select: { id: true } });
      level = next.map((n) => n.id);
      below.push(...level);
    }
    const descendants = await this.prisma.programme.findMany({
      where: { id: { in: below } },
      include: {
        versions: { select: { academicYear: true } },
        _count: { select: { children: true, students: true, subjects: true, internalTests: true, nominalRolls: true, movementsFrom: true, movementsTo: true, moderationRuns: true } },
      },
    });
    const withYear = descendants.filter((d) => d.versions.some((v) => v.academicYear === year));
    // Only from this year: removing the year would leave it with no details at all, so it goes too (deepest first).
    const orphans = withYear.filter((d) => d.versions.length === 1);
    for (const d of orphans) {
      const c = d._count;
      const used = [
        [c.students, 'student'], [c.subjects, 'subject'], [c.internalTests, 'internal test'], [c.nominalRolls, 'nominal roll'],
        [c.movementsFrom + c.movementsTo, 'transfer / rejoin record'], [c.moderationRuns, 'moderation run'],
      ].filter(([n]) => (n as number) > 0).map(([n, label]) => `${n} ${label}${n === 1 ? '' : 's'}`);
      if (used.length > 0) {
        throw new ConflictException(`${year} cannot be removed: "${d.name}" exists only from ${year} and is used (${used.join(', ')}). Remove what uses it first.`);
      }
    }
    const doomed = orphans.map((d) => d.id).sort((a, b) => below.indexOf(b) - below.indexOf(a));
    const surviving = descendants.find((d) => d.parentId !== null && doomed.includes(d.parentId) && !doomed.includes(d.id));
    if (surviving) throw new ConflictException(`${year} cannot be removed: "${surviving.name}" has details from other years but sits under something that exists only from ${year}.`);
    const keep = withYear.filter((d) => d.versions.length > 1).map((d) => d.id);

    await this.prisma.$transaction(async (tx) => {
      await tx.programmeVersion.deleteMany({ where: { academicYear: year, programmeId: { in: [id, ...keep] } } });
      for (const orphan of doomed) await tx.programme.delete({ where: { id: orphan } });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PROGRAMME_VERSION_DELETED',
          entity: 'programme',
          entityId: String(id),
          details: { academicYear: year, childrenUpdated: keep.length, childrenDeleted: doomed.length },
        },
      });
    });
    return this.detail(id, year);
  }

  /**
   * Copies a node under the same parent, with the details of one batch only: the year on screen (the details that apply to it
   * become the copy's own for that year). Other batches do not get the copy. Without a year, every year's details are copied.
   * Children are not copied.
   */
  async clone(id: number, actorId: number, year?: number): Promise<ProgrammeDetail> {
    const source = await this.prisma.programme.findUnique({ where: { id }, include: { versions: true } });
    if (!source) throw new NotFoundException('Programme not found');
    const applying = year === undefined ? undefined : versionFor(source.versions, year);
    const versions = year === undefined ? source.versions : applying ? [{ ...applying, academicYear: year }] : [];
    if (year !== undefined && versions.length === 0) throw new BadRequestException(`It has no details for ${year} to copy.`);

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
            create: versions.map((v) => ({
              academicYear: v.academicYear,
              regulationYear: v.regulationYear,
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
        data: { userId: actorId, action: 'PROGRAMME_CLONED', entity: 'programme', entityId: String(row.id), details: { from: id, code, academicYear: year ?? null } },
      });
      return row;
    });
    return this.detail(copy.id, year);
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

  /**
   * Delete, with the academic year on screen. A record that has details for several years only loses that year's details.
   * Otherwise the record is deleted, provided nothing uses it (otherwise what uses it is named, by year).
   */
  async remove(id: number, actorId: number, year?: number): Promise<{ deleted: boolean }> {
    const existing = await this.prisma.programme.findUnique({
      where: { id },
      include: {
        versions: { select: { academicYear: true } },
        _count: { select: { children: true, students: true, subjects: true, internalTests: true, nominalRolls: true, movementsFrom: true, movementsTo: true, moderationRuns: true } },
      },
    });
    if (!existing) throw new NotFoundException('Programme not found');
    if (existing._count.children > 0) {
      throw new ConflictException('Remove what is under it first: this one still has categories or branches.');
    }
    if (year !== undefined && existing.versions.length > 1 && existing.versions.some((v) => v.academicYear === year)) {
      await this.removeVersion(id, year, actorId);
      return { deleted: false };
    }

    const c = existing._count;
    const used = [
      [c.students, 'student'], [c.subjects, 'subject'], [c.internalTests, 'internal test'], [c.nominalRolls, 'nominal roll'],
      [c.movementsFrom + c.movementsTo, 'transfer / rejoin record'], [c.moderationRuns, 'moderation run'],
    ].filter(([n]) => (n as number) > 0).map(([n, label]) => `${n} ${label}${n === 1 ? '' : 's'}`);
    if (used.length > 0) {
      // Say in which years, so it is clear that the year on screen itself may have nothing.
      const [studentYears, subjectYears] = await Promise.all([
        this.prisma.student.groupBy({ by: ['academicYear'], where: { branchId: id }, _count: true, orderBy: { academicYear: 'asc' } }),
        this.prisma.subject.groupBy({ by: ['academicYear'], where: { branchId: id }, _count: true, orderBy: { academicYear: 'asc' } }),
      ]);
      const yearsOf = (rows: { academicYear: number; _count: number }[]) => rows.map((r) => `${r._count} in ${r.academicYear}`).join(', ');
      const where = [
        studentYears.length > 0 ? `students: ${yearsOf(studentYears)}` : '',
        subjectYears.length > 0 ? `subjects: ${yearsOf(subjectYears)}` : '',
      ].filter(Boolean).join('; ');
      const here = year !== undefined && !existing.versions.some((v) => v.academicYear === year)
        ? ` It has no details of its own for ${year}; ${year} only follows an earlier year's details.` : '';
      throw new ConflictException(
        `"${existing.name}" cannot be deleted because it is used in other academic years (${used.join(', ')}). ${where ? `By year, ${where}.` : ''}${here}`,
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.programme.delete({ where: { id } });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'PROGRAMME_DELETED', entity: 'programme', entityId: String(id), details: { code: existing.code, name: existing.name, academicYear: year ?? null } },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') {
        throw new ConflictException('It is in use by other records and cannot be deleted.');
      }
      throw error;
    }
    return { deleted: true };
  }

  /**
   * Brings down, for an academic year, what sits directly under a record: each category of a level, or each branch of a
   * category, gets its own details for that year, taking this record's configuration for the year (including its fees).
   * Records that already have details for the year, that start later, or that stop before it are left alone.
   */
  async copyChildren(id: number, year: number, actorId: number): Promise<{ created: number; skipped: number }> {
    const target = await this.prisma.programme.findUnique({ where: { id }, include: { versions: true, children: { include: { versions: true } } } });
    if (!target) throw new NotFoundException('Programme not found');
    if (!CHILD_KIND[target.kind]) throw new BadRequestException('A branch cannot have anything under it');
    if (!target.versions.some((v) => v.academicYear === year)) {
      throw new BadRequestException(`Save the details of ${year} for "${target.name}" first. They are what the ${year} details of what is under it start from.`);
    }
    const parentVersion = target.versions.find((v) => v.academicYear === year) ?? null;
    const data = versionData(readConfig(parentVersion));
    // When this batch follows an earlier regulation, what is under it follows that regulation too.
    const regulation = parentVersion?.regulationYear ?? null;

    const offered = target.children.filter(
      (c) => c.versions.length > 0 && Math.min(...c.versions.map((v) => v.academicYear)) <= year,
    );
    const fresh = offered.filter((c) => !c.versions.some((v) => v.academicYear === year));
    if (offered.length === 0) throw new BadRequestException(`Nothing under "${target.name}" is offered in ${year} yet.`);

    await this.prisma.$transaction(async (tx) => {
      for (const child of fresh) {
        // The details come from this batch (the parent); the regulation year is the parent's.
        await tx.programmeVersion.create({ data: { programmeId: child.id, academicYear: year, ...(regulation === null ? {} : { regulationYear: regulation }), ...data } });
      }
      await tx.auditLog.create({
        data: { userId: actorId, action: 'PROGRAMME_CHILDREN_COPIED', entity: 'programme', entityId: String(id), details: { academicYear: year, created: fresh.length, skipped: offered.length - fresh.length } },
      });
    });
    return { created: fresh.length, skipped: offered.length - fresh.length };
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
