import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_MARK_LABELS,
  formatLtpc,
  SUBJECT_COMPONENTS,
  type MarkLabels,
  type LevelConfig,
  type SchemeDefaults,
  type SubjectComponent,
  type SubjectCreateInput,
  type SubjectFields,
  type SubjectMigrateInput,
  type SubjectMigrateResult,
  type SubjectMigrateRowResult,
  type SubjectRecord,
  type SubjectsList,
  type SubjectsScreen,
  type SubjectUpdateInput,
} from '@ems/shared';
import type { Prisma, Subject } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { applicableVersion, loadChain } from '../programmes/versions.js';

type SubjectRow = Subject & {
  handlingStaff: { staffId: number; section: string }[];
  outcomes: { poMapping: string; btLevel: string }[];
};

const withStaff = {
  handlingStaff: { select: { staffId: true, section: true }, orderBy: { id: 'asc' as const } },
  outcomes: { select: { poMapping: true, btLevel: true }, orderBy: { coNo: 'asc' as const } },
};

const toRecord = (row: SubjectRow): SubjectRecord => ({
  id: row.id,
  academicYear: row.academicYear,
  branchId: row.branchId,
  semesterNo: row.semesterNo,
  partNo: row.partNo,
  serialNo: row.serialNo,
  paperNo: row.paperNo,
  code: row.code,
  aliasName: row.aliasName,
  name: row.name,
  subjectType: row.subjectType,
  regulation: row.regulation,
  category: row.category,
  prescribedHours: row.prescribedHours,
  labExperiments: row.labExperiments,
  components: row.components.filter((c): c is SubjectComponent => (SUBJECT_COMPONENTS as readonly string[]).includes(c)),
  internalMax: row.internalMax,
  internalMin: row.internalMin,
  externalMax: row.externalMax,
  externalMin: row.externalMin,
  totalMax: row.totalMax,
  totalMin: row.totalMin,
  externalValuationMax: row.externalValuationMax,
  onlineExamMax: row.onlineExamMax,
  valuationMode: row.valuationMode,
  ignoreInSemester: row.ignoreInSemester,
  lectureHours: row.lectureHours,
  tutorialHours: row.tutorialHours,
  practicalHours: row.practicalHours,
  credits: row.credits,
  examFee: row.examFee === null ? null : row.examFee.toNumber(),
  arrearFee: row.arrearFee === null ? null : row.arrearFee.toNumber(),
  reattempt: row.reattempt,
  handlingStaff: row.handlingStaff,
  outcomes: row.outcomes,
  boardId: row.boardId,
  departmentId: row.departmentId,
  updatedAt: row.updatedAt.toISOString(),
});

export const staffRows = (f: SubjectFields) => f.handlingStaff.map((r) => ({ staffId: r.staffId as number, section: r.section }));

export const outcomeRows = (f: SubjectFields) => f.outcomes.map((o, i) => ({ coNo: i + 1, poMapping: o.poMapping, btLevel: o.btLevel }));

export const fieldsData = (f: SubjectFields) => ({
  semesterNo: f.semesterNo as number,
  partNo: f.partNo,
  serialNo: f.serialNo,
  paperNo: f.paperNo,
  code: f.code,
  aliasName: f.aliasName,
  name: f.name,
  subjectType: f.subjectType,
  regulation: f.regulation,
  category: f.category,
  prescribedHours: f.prescribedHours,
  labExperiments: f.labExperiments,
  components: f.components,
  internalMax: f.internalMax,
  internalMin: f.internalMin,
  externalMax: f.externalMax,
  externalMin: f.externalMin,
  totalMax: f.totalMax,
  totalMin: f.totalMin,
  externalValuationMax: f.externalValuationMax,
  onlineExamMax: f.onlineExamMax,
  valuationMode: f.valuationMode,
  ignoreInSemester: f.ignoreInSemester,
  lectureHours: f.lectureHours,
  tutorialHours: f.tutorialHours,
  practicalHours: f.practicalHours,
  credits: f.credits,
  ltpc: formatLtpc(f.lectureHours, f.tutorialHours, f.practicalHours, f.credits),
  examFee: f.examFee,
  arrearFee: f.arrearFee,
  reattempt: f.reattempt,
  boardId: f.boardId,
  departmentId: f.departmentId,
});

const noDefaults = (): SchemeDefaults => ({
  internalMax: null,
  internalMin: null,
  externalMax: null,
  externalMin: null,
  totalMax: null,
  totalMin: null,
});

@Injectable()
export class SubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: filter choices plus the subjects for the starting filter, in one response. */
  async screen(year?: number, branchId?: number): Promise<SubjectsScreen> {
    const [branches, boards, departments, staff, yearRows, regulations] = await Promise.all([
      this.lookups.branches(),
      this.lookups.boards(),
      this.lookups.departments(),
      this.prisma.staff.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' }, select: { id: true, loginId: true, name: true } }),
      // The batches kept under Setup → Entity Setting.
      this.lookups.batches(),
      this.lookups.regulations(),
    ]);
    const years = [...yearRows];
    const startYear = year ?? years[0] ?? new Date().getFullYear();
    if (!years.includes(startYear)) years.unshift(startYear);
    const startBranch = branchId ?? branches[0]?.id;
    return { branches, years, regulations, boards, departments, staff: staff.map((m) => ({ ...m, loginId: m.loginId ?? '' })), ...(await this.list(startYear, startBranch)) };
  }

  async list(year?: number, branchId?: number): Promise<SubjectsList> {
    const academicYear = year ?? new Date().getFullYear();
    if (branchId === undefined) return { academicYear, branchId: null, subjects: [], defaults: noDefaults(), markLabels: DEFAULT_MARK_LABELS };
    const [rows, scheme] = await Promise.all([
      this.prisma.subject.findMany({
        where: { academicYear, branchId },
        orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
        include: withStaff,
      }),
      this.schemeFor(branchId, academicYear),
    ]);
    return { academicYear, branchId, subjects: rows.map(toRecord), ...scheme };
  }

  async create(input: SubjectCreateInput, actorId: number): Promise<SubjectRecord> {
    const branch = await this.prisma.programme.findUnique({ where: { id: input.branchId } });
    if (branch?.kind !== 'BRANCH') throw new BadRequestException('Choose a branch');
    await this.lookups.assertBatch(input.academicYear);
    await this.lookups.assertRegulation(input.regulation);
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.subject.create({
          data: {
            academicYear: input.academicYear,
            branchId: input.branchId,
            ...fieldsData(input),
            handlingStaff: { create: staffRows(input) },
            outcomes: { create: outcomeRows(input) },
          },
          include: withStaff,
        });
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'SUBJECT_CREATED',
            entity: 'subject',
            entityId: String(created.id),
            details: { academicYear: input.academicYear, branchId: input.branchId, code: input.code, name: input.name },
          },
        });
        return created;
      }),
    );
    return toRecord(row);
  }

  async update(id: number, input: SubjectUpdateInput, actorId: number): Promise<SubjectRecord> {
    const existing = await this.prisma.subject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Subject not found');
    // A regulation saved before the list existed is kept as it is; a changed one must come from the list.
    if (input.regulation.trim() !== existing.regulation.trim()) await this.lookups.assertRegulation(input.regulation);
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.subject.update({
          where: { id },
          data: { ...fieldsData(input), handlingStaff: { deleteMany: {}, create: staffRows(input) }, outcomes: { deleteMany: {}, create: outcomeRows(input) } },
          include: withStaff,
        });
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'SUBJECT_UPDATED',
            entity: 'subject',
            entityId: String(id),
            details: { before: { code: existing.code, name: existing.name }, after: { code: input.code, name: input.name } },
          },
        });
        return updated;
      }),
    );
    return toRecord(row);
  }

  /**
   * Carries subjects over to another academic year and/or branch, each under the code it was given. Marks, fees, classification
   * and course outcomes come along; handling staff only when asked. Every row is checked first and nothing is saved if any
   * row has a problem, so a migration is never half done.
   */
  async migrate(input: SubjectMigrateInput, actorId: number): Promise<SubjectMigrateResult> {
    const target = await this.prisma.programme.findUnique({ where: { id: input.toBranchId }, select: { kind: true } });
    if (target?.kind !== 'BRANCH') throw new BadRequestException('Choose the course to migrate to.');
    await this.lookups.assertBatch(input.toYear);

    const sources = await this.prisma.subject.findMany({ where: { id: { in: input.items.map((i) => i.subjectId) } }, include: withStaff });
    const byId = new Map(sources.map((s) => [s.id, s]));
    const taken = new Set(
      (
        await this.prisma.subject.findMany({
          where: { academicYear: input.toYear, branchId: input.toBranchId, code: { in: input.items.map((i) => i.newCode) } },
          select: { code: true },
        })
      ).map((s) => s.code),
    );

    const seen = new Set<string>();
    const rows: SubjectMigrateRowResult[] = input.items.map((item) => {
      const source = byId.get(item.subjectId);
      let error: string | null = null;
      if (!source) error = 'This subject no longer exists.';
      else if (seen.has(item.newCode)) error = `The new code ${item.newCode} is used twice in this migration.`;
      else if (taken.has(item.newCode)) error = `The code ${item.newCode} already exists in the course and year you are migrating to.`;
      seen.add(item.newCode);
      return { subjectId: item.subjectId, code: source?.code ?? '', newCode: item.newCode, error };
    });
    if (rows.some((r) => r.error !== null)) return { migrated: 0, rows };

    await this.write(() =>
      this.prisma.$transaction(
        async (tx) => {
          for (const item of input.items) {
            const source = byId.get(item.subjectId)!;
            await tx.subject.create({
              data: {
                academicYear: input.toYear,
                branchId: input.toBranchId,
                ...fieldsData(toRecord(source)),
                code: item.newCode,
                handlingStaff: { create: input.copyStaff ? source.handlingStaff.map((r) => ({ staffId: r.staffId, section: r.section })) : [] },
                outcomes: { create: source.outcomes.map((o, i) => ({ coNo: i + 1, poMapping: o.poMapping, btLevel: o.btLevel })) },
              },
            });
          }
          await tx.auditLog.create({
            data: {
              userId: actorId,
              action: 'SUBJECTS_MIGRATED',
              entity: 'subject',
              entityId: 'migrate',
              details: { count: input.items.length, toYear: input.toYear, toBranchId: input.toBranchId, copyStaff: input.copyStaff },
            },
          });
        },
        { timeout: 60_000, maxWait: 10_000 },
      ),
    );
    return { migrated: rows.length, rows };
  }

  /** Copies a subject within the same year and branch, with a new code. */
  async clone(id: number, actorId: number): Promise<SubjectRecord> {
    const source = await this.prisma.subject.findUnique({ where: { id }, include: withStaff });
    if (!source) throw new NotFoundException('Subject not found');
    const taken = (code: string): Prisma.SubjectWhereInput => ({ academicYear: source.academicYear, branchId: source.branchId, code });
    let code = `${source.code}-COPY`;
    for (let n = 2; await this.prisma.subject.findFirst({ where: taken(code), select: { id: true } }); n++) {
      code = `${source.code}-COPY${n}`;
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.subject.create({
        data: {
          academicYear: source.academicYear,
          branchId: source.branchId,
          ...fieldsData(toRecord(source)),
          code,
          name: `${source.name} (copy)`,
          handlingStaff: { create: source.handlingStaff.map((r) => ({ staffId: r.staffId, section: r.section })) },
          outcomes: { create: source.outcomes.map((o, i) => ({ coNo: i + 1, poMapping: o.poMapping, btLevel: o.btLevel })) },
        },
        include: withStaff,
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'SUBJECT_CLONED', entity: 'subject', entityId: String(created.id), details: { from: id, code } },
      });
      return created;
    });
    return toRecord(row);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.subject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Subject not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.subject.delete({ where: { id } });
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'SUBJECT_DELETED',
            entity: 'subject',
            entityId: String(id),
            details: { academicYear: existing.academicYear, branchId: existing.branchId, code: existing.code, name: existing.name },
          },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') {
        throw new ConflictException('Students are registered for this subject, so it cannot be deleted.');
      }
      throw error;
    }
  }

  /* ---------- helpers ---------- */

  /** Turns a duplicate-code database error into a clear message. */
  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2002') {
        throw new ConflictException('That subject code is already used for this academic year and branch.');
      }
      if (code === 'P2003') throw new BadRequestException('Choose the board, department and staff from the lists.');
      throw error;
    }
  }

  /**
   * The marks offered for a new subject and the names this institution uses for the marks columns.
   * Both come from the nearest programme (the branch, then its category, then its level) that sets them.
   */
  private async schemeFor(branchId: number, year: number): Promise<{ defaults: SchemeDefaults; markLabels: MarkLabels }> {
    return this.schemeOf(await loadChain(this.prisma, branchId), year);
  }

  private schemeOf(nodes: Awaited<ReturnType<typeof loadChain>>, year: number): { defaults: SchemeDefaults; markLabels: MarkLabels } {
    const chain: Partial<LevelConfig['valuation']>[] = [];
    for (const node of nodes) {
      const valuation = applicableVersion(node.versions, year)?.valuation;
      if (valuation) chain.push(valuation as Partial<LevelConfig['valuation']>);
    }
    const v = chain.find((c) => Object.values(c).some((x) => x && (x.max != null || x.min != null)));
    const caption = (key: keyof MarkLabels) =>
      chain.map((c) => c[key]?.caption?.trim()).find((x) => x) || DEFAULT_MARK_LABELS[key];
    const markLabels: MarkLabels = { internal: caption('internal'), external: caption('external'), total: caption('total') };
    if (!v) return { defaults: noDefaults(), markLabels };
    return {
      defaults: {
        internalMax: v.internal?.max ?? null,
        internalMin: v.internal?.min ?? null,
        externalMax: v.external?.max ?? null,
        externalMin: v.external?.min ?? null,
        totalMax: v.total?.max ?? null,
        totalMin: v.total?.min ?? null,
      },
      markLabels,
    };
  }
}
