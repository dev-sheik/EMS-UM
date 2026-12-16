import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  computeResult,
  percent,
  requiredModeration,
  studentSemester,
  withinLimits,
  type AnalysisLine,
  type ExternalCell,
  type MarkCell,
  type ModerationData,
  type ModerationFilter,
  type ModerationRow,
  type ModerationScreen,
  type ModerationUpdateInput,
  type SemesterGradeBand,
  type SpecialGrades,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() !== '' ? v : fallback);
const DEFAULT_ALLOWANCE = 5;

interface Evaluation {
  data: ModerationData;
}

/**
 * Moderation: marks added to the end semester mark of a student who fails exactly one subject of a semester by no more
 * than the allowed marks. These rules (one failed subject, a per-semester limit) are the first version and are kept in
 * one place, `evaluate`, so they are easy to change.
 */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly lookups: LookupsService,
  ) {}

  async screen(filter: ModerationFilter): Promise<ModerationScreen> {
    const [cycles, levels, batchRows] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.prisma.programme.findMany({ where: { kind: 'LEVEL' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, name: true } }),
      // The batches kept under Setup → Entity Setting.
      this.lookups.batches(),
    ]);
    const chosen = cycles.find((c) => c.id === filter.cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const batches = batchRows;
    const batchYear = filter.batchYear ?? batches.find((b) => chosen === undefined || b <= chosen.year) ?? batches[0] ?? null;
    const resolved: ModerationFilter = {
      ...filter,
      cycleId: chosen?.id ?? null,
      batchYear,
      levelId: filter.levelId ?? levels[0]?.id ?? null,
      semesterNo: filter.semesterNo ?? (chosen && batchYear !== null ? studentSemester(chosen, batchYear, 1) : null),
    };
    return { ...(await this.data(resolved)), cycles: cycles.map(toCycleOption), levels, batches };
  }

  async data(filter: ModerationFilter): Promise<ModerationData> {
    return (await this.evaluate(filter)).data;
  }

  /** Adds the required marks to the selected rows that are still eligible, as one run that can be reversed. */
  async update(input: ModerationUpdateInput, actorId: number): Promise<ModerationData> {
    const filter: ModerationFilter = { ...input };
    const { data } = await this.evaluate(filter);
    if (data.published) throw new ConflictException('The results of this exam cycle are published. Unpublish them under Setup → Result Publication first.');
    if (data.lastRun?.status === 'APPLIED') throw new ConflictException('Moderation has already been applied for this batch, degree and semester. Reverse it first to apply it again.');
    const wanted = new Set(input.selected);
    const rows = data.rows.filter((r) => wanted.has(r.key));
    if (rows.length === 0) throw new BadRequestException('None of the selected rows is eligible any more. Run moderation again.');

    await this.prisma.$transaction(async (tx) => {
      const run = await tx.moderationRun.create({
        data: {
          cycleId: input.cycleId, batchYear: input.batchYear, levelId: input.levelId, semesterNo: input.semesterNo,
          maxPerSemester: input.maxPerSemester, maxPerSubject: input.maxPerSubject, studentsCount: new Set(rows.map((r) => r.studentId)).size,
          marksGiven: rows.reduce((n, r) => n + r.required, 0), appliedById: actorId,
        },
      });
      for (const r of rows) {
        await tx.externalMark.updateMany({
          where: { cycleId: input.cycleId, studentId: r.studentId, subjectId: r.subjectId },
          data: { moderationMarks: r.required, moderationRunId: run.id, updatedById: actorId },
        });
      }
      await tx.auditLog.create({
        data: { userId: actorId, action: 'MODERATION_APPLIED', entity: 'moderation_run', entityId: String(run.id), details: { students: run.studentsCount, marks: rows.length, marksGiven: Number(run.marksGiven) } },
      });
    });
    return this.data(filter);
  }

  /** Takes back the latest applied run for the scope. */
  async reverse(filter: ModerationFilter, actorId: number): Promise<ModerationData> {
    const { data } = await this.evaluate(filter);
    if (data.published) throw new ConflictException('The results of this exam cycle are published. Unpublish them under Setup → Result Publication first.');
    if (data.lastRun?.status !== 'APPLIED') throw new NotFoundException('There is no applied moderation to reverse for this batch, degree and semester.');
    const run = data.lastRun;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.externalMark.updateMany({ where: { moderationRunId: run.id }, data: { moderationMarks: 0, moderationRunId: null, updatedById: actorId } });
      await tx.moderationRun.update({ where: { id: run.id }, data: { status: 'REVERSED', reversedAt: new Date(), reversedById: actorId } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'MODERATION_REVERSED', entity: 'moderation_run', entityId: String(run.id), details: { marks: count } } });
    });
    return this.data(filter);
  }

  private async evaluate(filter: ModerationFilter): Promise<Evaluation> {
    const empty: ModerationData = { filter, rows: [], course: [], subject: [], summary: this.line('all', 'Total', 0, 0, 0), lastRun: null, published: false };
    const { cycleId, batchYear, levelId, semesterNo } = filter;
    if (cycleId === null || batchYear === null || levelId === null || semesterNo === null) return { data: empty };

    const programmes = await this.prisma.programme.findMany({ select: { id: true, parentId: true, kind: true, name: true } });
    const byId = new Map(programmes.map((p) => [p.id, p]));
    const levelOf = (id: number): number | null => {
      let node = byId.get(id);
      while (node && node.kind !== 'LEVEL') node = node.parentId === null ? undefined : byId.get(node.parentId);
      return node?.id ?? null;
    };
    const branchIds = programmes.filter((p) => p.kind === 'BRANCH' && levelOf(p.id) === levelId).map((p) => p.id);

    const [roll, publication, lastRun, schemes, special] = await Promise.all([
      this.prisma.nominalRollStudent.findMany({
        where: { roll: { cycleId, batchYear, branchId: { in: branchIds } } },
        include: { student: { select: { name: true, registerNo: true, admissionNo: true, branchId: true } }, subjects: { select: { subjectId: true } } },
      }),
      this.prisma.resultPublication.findUnique({ where: { cycleId } }),
      this.prisma.moderationRun.findFirst({ where: { cycleId, batchYear, levelId, semesterNo }, orderBy: { id: 'desc' } }),
      this.prisma.semesterGradeScheme.findMany({ where: { effectiveFrom: { lte: batchYear } }, orderBy: { effectiveFrom: 'desc' }, take: 1, include: { bands: { orderBy: { marksFrom: 'desc' } } } }),
      this.specialGrades(),
    ]);
    const bands: SemesterGradeBand[] = (schemes[0]?.bands ?? []).map((b) => ({
      marksFrom: Number(b.marksFrom), marksTo: Number(b.marksTo), classification: b.classification, grade: b.grade, gradePoint: Number(b.gradePoint),
    }));

    const subjectIds = [...new Set(roll.flatMap((r) => r.subjects.map((s) => s.subjectId)))];
    const studentIds = roll.map((r) => r.studentId);
    const [subjects, internal, external] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: subjectIds }, semesterNo }, orderBy: [{ serialNo: 'asc' }, { code: 'asc' }] }),
      this.prisma.internalMark.findMany({ where: { cycleId, studentId: { in: studentIds }, subjectId: { in: subjectIds } } }),
      this.prisma.externalMark.findMany({ where: { cycleId, studentId: { in: studentIds }, subjectId: { in: subjectIds } } }),
    ]);
    const subjectOf = new Map(subjects.map((s) => [s.id, s]));
    const internalOf = new Map(internal.map((m) => [`${m.studentId}:${m.subjectId}`, m]));
    const externalOf = new Map(external.map((m) => [`${m.studentId}:${m.subjectId}`, m]));

    const rows: ModerationRow[] = [];
    const course = new Map<string, { label: string; registered: number; before: number; after: number }>();
    const bySubject = new Map<string, { label: string; registered: number; before: number; after: number }>();
    const bump = (map: typeof course, key: string, label: string) => map.get(key) ?? map.set(key, { label, registered: 0, before: 0, after: 0 }).get(key)!;
    let students = 0;
    let passedBefore = 0;
    let beneficiaries = 0;

    for (const rs of roll) {
      const mine = rs.subjects.map((s) => subjectOf.get(s.subjectId)).filter((s): s is NonNullable<typeof s> => s !== undefined);
      if (mine.length === 0) continue;
      const branch = byId.get(rs.student.branchId)?.name ?? '';
      const evaluated = mine.map((s) => {
        const i = internalOf.get(`${rs.studentId}:${s.id}`);
        const e = externalOf.get(`${rs.studentId}:${s.id}`);
        const internalCell: MarkCell = i ? { status: i.status, mark: num(i.mark) } : { status: 'NONE', mark: null };
        const externalCell: ExternalCell = e && !(e.status === 'MARK' && e.mark === null) ? { status: e.status, mark: num(e.mark) } : { status: 'NONE', mark: null };
        const scheme = { internalMax: s.internalMax, internalMin: s.internalMin, externalMax: s.externalMax, externalMin: s.externalMin, totalMax: s.totalMax, totalMin: s.totalMin };
        const before = computeResult(scheme, internalCell, externalCell, 0, bands, special);
        return { s, scheme, internalCell, externalCell, before, applied: e ? Number(e.moderationMarks) : 0, total: before.total };
      });
      const failed = evaluated.filter((x) => x.before.result === 'REAPPEAR');
      const allOthersPass = evaluated.every((x) => x.before.result === 'PASS' || x.before.result === 'REAPPEAR') && evaluated.filter((x) => x.before.result !== 'PASS').length === 1;
      let eligible: (typeof evaluated)[number] | null = null;
      let required = 0;
      if (failed.length === 1 && allOthersPass) {
        const f = failed[0]!;
        const need = requiredModeration(f.scheme, f.internalCell, f.externalCell);
        if (need !== null && withinLimits(need, filter.maxPerSemester, filter.maxPerSubject)) {
          eligible = f;
          required = need;
        }
      }

      students++;
      const allPass = evaluated.every((x) => x.before.result === 'PASS');
      if (allPass) passedBefore++;
      if (eligible) beneficiaries++;
      const c = bump(course, branch, branch);
      c.registered++;
      if (allPass) c.before++;
      if (eligible) c.after++;
      for (const x of evaluated) {
        const sub = bump(bySubject, x.s.code, x.s.code);
        sub.registered++;
        if (x.before.result === 'PASS') sub.before++;
        if (eligible && x === eligible) sub.after++;
      }
      if (eligible) {
        const t = eligible.total ?? 0;
        rows.push({
          key: `${rs.studentId}:${eligible.s.id}`, studentId: rs.studentId, subjectId: eligible.s.id, branch,
          registerNo: rs.student.registerNo ?? rs.student.admissionNo, semesterNo, code: eligible.s.code, credits: eligible.s.credits,
          internalMax: eligible.s.internalMax, internalMin: eligible.s.internalMin, internalMark: eligible.internalCell.mark,
          externalMax: eligible.s.externalMax, externalMin: eligible.s.externalMin, externalMark: eligible.externalCell.mark,
          totalMin: eligible.s.totalMin, totalMark: t, required, applied: eligible.applied,
        });
      }
    }

    rows.sort((a, b) => a.branch.localeCompare(b.branch) || a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }) || a.code.localeCompare(b.code));
    const lines = (map: typeof course): AnalysisLine[] =>
      [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => this.line(k, v.label, v.registered, v.before, v.after));
    return {
      data: {
        filter, rows, course: lines(course), subject: lines(bySubject), summary: this.line('all', 'Total', students, passedBefore, beneficiaries),
        lastRun: lastRun ? { id: lastRun.id, status: lastRun.status, studentsCount: lastRun.studentsCount, marksGiven: Number(lastRun.marksGiven), appliedAt: lastRun.appliedAt.toISOString() } : null,
        published: publication?.published === true,
      },
    };
  }

  private line(key: string, label: string, registered: number, before: number, after: number): AnalysisLine {
    return { key, label, registered, passedBefore: before, passPercentBefore: percent(before, registered), passedAfter: after, totalAfter: before + after, passPercentAfter: percent(before + after, registered) };
  }

  private async specialGrades(): Promise<SpecialGrades> {
    return {
      absent: text(await this.settings.get('exam.grade.absent'), 'UA'),
      reappear: text(await this.settings.get('exam.grade.reappear'), 'U'),
      withheld: text(await this.settings.get('exam.grade.withheld'), 'WH'),
    };
  }
}

export { DEFAULT_ALLOWANCE };
