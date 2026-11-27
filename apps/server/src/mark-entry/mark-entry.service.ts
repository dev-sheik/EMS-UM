import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  computeResult,
  computeSheetResult,
  markSheetScheme,
  parseMarkText,
  RESULT_TEXT,
  RESULT_WORDS,
  type ExternalCell,
  type MarkCell,
  type MarkEntryData,
  type MarkEntryFilter,
  type MarkEntryRow,
  type MarkEntryScreen,
  type MarkSheetScheme,
  type PaperKind,
  type SemesterGradeBand,
  type SheetResult,
  type SpecialGrades,
  type SubjectImportResult,
  type SubjectImportRowResult,
  type ValCell,
} from '@ems/shared';
import { cellText, norm } from '../common/import-helpers.js';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { lineOf, markSheetWorkbook } from './mark-sheet.workbook.js';

const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() !== '' ? v : fallback);
const same = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) < 0.005);
const show = (n: number | null) => (n === null ? 'empty' : String(n));
const lower = (s: string) => s.trim().toLowerCase();

/** The header of each column of the upload, normalised (see `norm`), with the other spellings accepted. */
const COLUMNS = {
  dummy: ['dummynumber', 'dummyno', 'dummy'],
  register: ['registernumber', 'registerno', 'regno', 'regnumber'],
  batch: ['batch'],
  major: ['major', 'branch', 'branchcode'],
  qpCode: ['qpcode', 'qpcodeno'],
  subCode: ['subcode', 'subjectcode'],
  credits: ['cr', 'credits', 'credit'],
  ciaMax: ['ciamax'],
  ciaMin: ['ciamin'],
  ciaMark: ['ciamark'],
  eseMax: ['esemax'],
  eseMin: ['esemin'],
  oexMax: ['oexmax'],
  oexMark: ['oexmark'],
  valMax: ['valmax'],
  valMark: ['valmark'],
  conMax: ['conmax'],
  conMark: ['conmark'],
  totMax: ['totmax'],
  totMin: ['totmin'],
  eseMark: ['esemark'],
  totMark: ['totmark'],
  result: ['res', 'result'],
  grade: ['gr', 'grade'],
  gradePoint: ['gp', 'gradepoint'],
  sem: ['sem', 'semester'],
} as const;
type Column = keyof typeof COLUMNS;
const LABEL: Record<Column, string> = {
  dummy: 'Dummy Number', register: 'Register Number', batch: 'Batch', major: 'Major', qpCode: 'Q.P.Code', subCode: 'Sub.Code', credits: 'CR.',
  ciaMax: 'CIA Max', ciaMin: 'CIA Min', ciaMark: 'CIA Mark', eseMax: 'ESE Max', eseMin: 'ESE Min', oexMax: 'OEX Max', oexMark: 'OEX Mark',
  valMax: 'VAL Max', valMark: 'VAL Mark', conMax: 'CON Max', conMark: 'CON Mark', totMax: 'TOT Max', totMin: 'TOT Min', eseMark: 'ESE Mark',
  totMark: 'TOT Mark', result: 'RES.', grade: 'GR.', gradePoint: 'G.P.', sem: 'SEM',
};
const KNOWN_EXTRA = new Set(['sno', 'slno', 'serialno', 'studentname', 'name']);

/** One registration of the batch and branch in the cycle, with what the sheet needs about it. */
interface Registration {
  studentId: number;
  subjectId: number;
  kind: 'REGULAR' | 'ARREAR' | 'IMPROVEMENT';
  registerNo: string;
  name: string;
  subjectCode: string;
  subjectName: string;
  semesterNo: number;
  qpCode: string;
  scheme: MarkSheetScheme;
}

interface Context {
  cycleId: number;
  batchYear: number;
  branchId: number;
  major: string;
  /** Code, short name and name of the branch, lower-cased: what the Major column may hold. */
  majorNames: Set<string>;
  registrations: Registration[];
  dummyOf: Map<string, number>;
  attendanceOf: Map<string, boolean>;
  internalOf: Map<string, { status: 'MARK' | 'ABSENT' | 'SHORTAGE'; mark: Prisma.Decimal | null }>;
  externalOf: Map<string, { status: 'MARK' | 'ABSENT' | 'WITHHELD'; mark: Prisma.Decimal | null; valuationMark: Prisma.Decimal | null; onlineExamMark: Prisma.Decimal | null; moderationMarks: Prisma.Decimal }>;
  bands: SemesterGradeBand[];
  special: SpecialGrades;
  decimals: number;
  published: boolean;
}

/** A checked sheet row that is ready to be saved. */
interface GoodRow {
  studentId: number;
  subjectId: number;
  cia: MarkCell;
  val: ValCell;
  oex: number;
  computed: SheetResult;
}

const key = (studentId: number, other: number | string) => `${studentId}:${other}`;

/**
 * Mark Entry (consolidated): the marks of a cycle, batch and branch from an uploaded mark sheet. Every row is matched to
 * the student by register number and checked against the student's batch and branch, their registration on the cycle's
 * nominal roll, the paper's Q.P. code, the dummy number of the answer script, the attendance and the subject's maxima,
 * so a mark can only ever be stored for the student and subject it belongs to. Nothing is saved unless every row is correct.
 */
@Injectable()
export class MarkEntryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly lookups: LookupsService,
  ) {}

  async screen(): Promise<MarkEntryScreen> {
    const [cycles, branches, batches] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      this.prisma.student.findMany({ distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } }),
    ]);
    return { cycles: cycles.map(toCycleOption), branches, batches: batches.map((b) => b.academicYear) };
  }

  async data(filter: MarkEntryFilter): Promise<MarkEntryData> {
    const empty: MarkEntryData = { filter, qpCodes: [], rows: [], published: false };
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) return empty;
    const ctx = await this.context(filter.cycleId, filter.batchYear, filter.branchId);
    const qpCodes = [...new Set(ctx.registrations.map((r) => r.qpCode).filter((c) => c !== ''))].sort();
    return { filter, qpCodes, rows: this.rows(ctx, filter.papers, filter.qpCode), published: ctx.published };
  }

  /** The mark sheet of the filter: every registration with its identity, maxima and the marks stored so far. */
  async export(filter: MarkEntryFilter, actorId: number): Promise<Buffer> {
    const { cycleId, batchYear, branchId } = this.require(filter);
    const ctx = await this.context(cycleId, batchYear, branchId);
    const rows = this.rows(ctx, filter.papers, filter.qpCode);
    const cycle = await this.prisma.examCycle.findUniqueOrThrow({ where: { id: cycleId } });
    await this.prisma.auditLog.create({
      data: { userId: actorId, action: 'MARK_SHEET_EXPORTED', entity: 'exam_cycle', entityId: String(cycleId), details: { batchYear, branchId, papers: filter.papers, qpCode: filter.qpCode, rows: rows.length } },
    });
    return markSheetWorkbook(rows.map(lineOf), `Mark sheet · ${cycle.name} (${cycle.year} ${cycle.semester}) · Batch ${batchYear} · ${ctx.major}`);
  }

  /**
   * Checks the uploaded sheet and, unless dryRun, saves its marks. All or nothing: a single row with a problem saves nothing,
   * because a mark stored against the wrong student cannot be allowed.
   */
  async import(buffer: Buffer, filter: MarkEntryFilter, dryRun: boolean, actorId: number): Promise<SubjectImportResult> {
    const { cycleId, batchYear, branchId } = this.require(filter);
    const ctx = await this.context(cycleId, batchYear, branchId);
    if (ctx.published && !dryRun) throw new ConflictException('The results of this exam cycle are published, so marks cannot be changed. Unpublish them under Setup → Result Publication first.');
    const { rows, ignoredColumns } = await this.read(buffer);

    // Register numbers of students outside this batch and branch, to say where a stray row belongs.
    const strays = await this.prisma.student.findMany({
      where: { registerNo: { in: rows.map((r) => r.get('register')).filter((v) => v !== ''), mode: 'insensitive' }, NOT: { academicYear: batchYear, branchId } },
      select: { registerNo: true, academicYear: true, branch: { select: { code: true, shortName: true, name: true } } },
    });
    const strayOf = new Map(strays.map((s) => [lower(s.registerNo ?? ''), s]));
    const regsOf = new Map<string, Registration[]>();
    for (const r of ctx.registrations) regsOf.set(lower(r.registerNo), [...(regsOf.get(lower(r.registerNo)) ?? []), r]);
    const dummyOwner = new Map([...ctx.dummyOf.entries()].map(([k, v]) => [`${k.split(':')[1]}#${v}`, Number(k.split(':')[0])]));

    const results: SubjectImportRowResult[] = [];
    const good: GoodRow[] = [];
    const seen = new Map<string, number>();
    for (const row of rows) {
      const errors: string[] = [];
      const notes: string[] = [];
      const reg = row.get('register');
      const subCode = row.get('subCode');
      const out: SubjectImportRowResult = { row: row.row, code: reg, name: subCode, target: '', errors, notes };
      results.push(out);

      if (reg === '') errors.push('Register Number is empty.');
      if (subCode === '') errors.push('Sub.Code is empty.');
      if (errors.length > 0) continue;

      const mine = regsOf.get(lower(reg));
      if (!mine) {
        const stray = strayOf.get(lower(reg));
        errors.push(
          stray
            ? `${reg} is a student of batch ${stray.academicYear}, ${stray.branch.code || stray.branch.shortName || stray.branch.name}, not of the batch and major chosen on the screen.`
            : `${reg} is not on the nominal roll of this exam cycle for batch ${batchYear}, ${ctx.major}.`,
        );
        continue;
      }
      out.name = `${subCode} · ${mine[0]?.name ?? ''}`;

      const batch = row.get('batch');
      if (batch !== String(batchYear)) errors.push(`Batch is ${batch || 'empty'} here; this sheet is for batch ${batchYear}.`);
      const major = row.get('major');
      if (!ctx.majorNames.has(lower(major))) errors.push(`Major is ${major || 'empty'} here; this sheet is for ${ctx.major}.`);

      const qp = row.get('qpCode');
      let matches = mine.filter((r) => lower(r.subjectCode) === lower(subCode));
      if (matches.length > 1) matches = matches.filter((r) => lower(r.qpCode) === lower(qp));
      const target = matches[0];
      if (!target || matches.length > 1) {
        errors.push(matches.length > 1 ? `${reg} is registered for ${subCode} more than once in this cycle.` : `${reg} is not registered for ${subCode} in this exam cycle.`);
        continue;
      }
      if (target.qpCode === '') errors.push(`${subCode} has no question paper code in this cycle's timetable. Assign it first.`);
      else if (lower(qp) !== lower(target.qpCode)) errors.push(`Q.P.Code is ${qp || 'empty'} here, but ${subCode} is paper ${target.qpCode} in this cycle.`);

      const k = key(target.studentId, target.subjectId);
      const firstRow = seen.get(k);
      if (firstRow !== undefined) {
        errors.push(`${reg} and ${subCode} are already on row ${firstRow}.`);
        continue;
      }
      seen.set(k, row.row);

      // The scheme columns must be the subject's: a different value means the sheet is not of this subject.
      const s = target.scheme;
      const fixed: [Column, number | null][] = [
        ['credits', s.credits], ['ciaMax', s.ciaMax], ['ciaMin', s.ciaMin], ['eseMax', s.eseMax], ['eseMin', s.eseMin], ['oexMax', s.oexMax],
        ['valMax', s.valMax], ['conMax', s.conMax], ['totMax', s.totMax], ['totMin', s.totMin], ['sem', target.semesterNo],
      ];
      for (const [col, expected] of fixed) {
        const got = this.number(row.get(col));
        if (got === undefined) errors.push(`${LABEL[col]} "${row.get(col)}" is not a number.`);
        else if (!same(got, expected)) errors.push(`${LABEL[col]} is ${show(got)} here, but ${show(expected)} for ${subCode}.`);
      }

      // CIA: a mark, AB or AS.
      const ciaParsed = parseMarkText(row.get('ciaMark'), ctx.decimals);
      let cia: MarkCell = { status: 'NONE', mark: null };
      if ('error' in ciaParsed) errors.push(`CIA Mark: ${ciaParsed.error}`);
      else {
        cia = ciaParsed.cell;
        if (cia.status === 'NONE' && (s.ciaMax ?? 0) > 0) errors.push('CIA Mark is empty. Enter the mark, AB or AS.');
        if (cia.status === 'MARK' && s.ciaMax !== null && (cia.mark ?? 0) > s.ciaMax) errors.push(`CIA Mark ${cia.mark} is above CIA Max ${s.ciaMax}.`);
      }

      // VAL: a mark, AB or WH.
      const valText = row.get('valMark').toUpperCase();
      let val: ValCell | null = null;
      if (valText === '') errors.push('VAL Mark is empty. Enter the valuation mark, AB (absent) or WH (withheld).');
      else if (valText === 'AB' || valText === 'UA') val = { status: 'ABSENT', mark: null };
      else if (valText === 'WH') val = { status: 'WITHHELD', mark: null };
      else {
        const v = this.number(valText);
        if (v === undefined || v === null || v < 0) errors.push(`VAL Mark "${row.get('valMark')}" is not a mark. Enter a number, AB or WH.`);
        else if (s.valMax !== null && v > s.valMax) errors.push(`VAL Mark ${v} is above VAL Max ${s.valMax}.`);
        else val = { status: 'MARK', mark: this.round(v, ctx.decimals) };
      }

      // OEX: a mark when the subject has an online exam, otherwise empty or 0.
      const oexValue = this.number(row.get('oexMark'));
      let oex = 0;
      if (oexValue === undefined || (oexValue !== null && oexValue < 0)) errors.push(`OEX Mark "${row.get('oexMark')}" is not a mark.`);
      else if (oexValue === null) {
        if (s.oexMax > 0 && val?.status === 'MARK') errors.push('OEX Mark is empty. This subject has an online exam.');
      } else if (oexValue > s.oexMax) errors.push(`OEX Mark ${oexValue} is above OEX Max ${s.oexMax}.`);
      else oex = this.round(oexValue, ctx.decimals);

      // The dummy number of the answer script must be the one this student was given for this paper.
      const dummyText = row.get('dummy');
      const stored = ctx.dummyOf.get(key(target.studentId, target.qpCode));
      const dummy = this.number(dummyText);
      if (dummy === undefined) errors.push(`Dummy Number "${dummyText}" is not a number.`);
      else if (val?.status === 'MARK' || dummy !== null) {
        if (stored === undefined) errors.push(`${reg} has no dummy number for ${target.qpCode}. Number the paper under Exam Preparation → Dummy Numbering first.`);
        else if (dummy === null) errors.push('Dummy Number is empty.');
        else if (dummy !== stored) {
          const owner = dummyOwner.get(`${target.qpCode}#${dummy}`);
          const ownerReg = owner === undefined ? undefined : ctx.registrations.find((r) => r.studentId === owner)?.registerNo;
          errors.push(`Dummy Number ${dummy} is not the one given to ${reg} for ${target.qpCode}${ownerReg ? ` (it is ${ownerReg}'s)` : ''}. The marks may be on the wrong line.`);
        }
      }

      // The attendance sheet, when taken, must agree with AB.
      const present = ctx.attendanceOf.get(key(target.studentId, target.qpCode));
      if (present === false && val?.status === 'MARK') errors.push(`${reg} was marked absent for ${target.qpCode} in the end semester attendance, so VAL Mark must be AB.`);
      if (present === true && val?.status === 'ABSENT') notes.push(`${reg} was marked present for ${target.qpCode} in the attendance, but VAL Mark is AB.`);

      if (errors.length > 0 || val === null) continue;
      const moderation = Number(ctx.externalOf.get(k)?.moderationMarks ?? 0);
      const computed = computeSheetResult(s, { cia, val, oex }, moderation, ctx.bands, ctx.special);

      // The worked-out columns may be empty; when filled they must agree.
      const checks: [Column, number | null][] = [['conMark', computed.con], ['eseMark', computed.ese], ['totMark', computed.total], ['gradePoint', computed.gradePoint]];
      for (const [col, expected] of checks) {
        const got = this.number(row.get(col));
        if (got === null) continue;
        if (got === undefined || !same(got, expected)) errors.push(`${LABEL[col]} is ${row.get(col)} here, but works out to ${show(expected)}.`);
      }
      const res = row.get('result').toUpperCase();
      if (res !== '' && !RESULT_WORDS[computed.result].includes(res)) errors.push(`RES. is ${res} here, but works out to ${RESULT_TEXT[computed.result] || 'pending'}.`);
      const gr = row.get('grade');
      if (gr !== '' && lower(gr) !== lower(computed.grade)) errors.push(`GR. is ${gr} here, but works out to ${computed.grade || 'empty'}.`);
      if (moderation > 0) notes.push(`Includes ${moderation} moderation marks already given.`);

      out.target = `${target.qpCode} · ESE ${show(computed.ese)} · TOT ${show(computed.total)} · ${RESULT_TEXT[computed.result] || 'pending'}`;
      if (errors.length === 0) good.push({ studentId: target.studentId, subjectId: target.subjectId, cia, val, oex, computed });
    }

    const valid = results.filter((r) => r.errors.length === 0).length;
    const result: SubjectImportResult = { dryRun, total: results.length, valid, imported: 0, ignoredColumns, rows: results };
    if (results.length === 0) throw new BadRequestException('The sheet has no rows of marks.');
    if (dryRun || valid !== results.length) return result;

    let internalChanged = 0;
    let externalChanged = 0;
    await this.prisma.$transaction(
      async (tx) => {
        // Checked again inside the transaction, so a publication in between is not missed.
        const publication = await tx.resultPublication.findUnique({ where: { cycleId } });
        if (publication?.published) throw new ConflictException('The results of this exam cycle were published meanwhile, so nothing was saved.');
        for (const g of good) {
          const base = { cycleId, studentId: g.studentId, subjectId: g.subjectId };
          const k = key(g.studentId, g.subjectId);
          if (g.cia.status !== 'NONE') {
            const before = ctx.internalOf.get(k);
            const data = { status: g.cia.status, mark: g.cia.mark, updatedById: actorId };
            if (!before || before.status !== data.status || !same(num(before.mark), data.mark)) internalChanged++;
            await tx.internalMark.upsert({ where: { cycleId_studentId_subjectId: base }, create: { ...base, ...data }, update: data });
          }
          const before = ctx.externalOf.get(k);
          const ext = g.computed.external;
          const data = {
            status: ext.status as 'MARK' | 'ABSENT' | 'WITHHELD',
            mark: ext.mark,
            valuationMark: g.val.mark,
            onlineExamMark: g.val.status === 'MARK' ? g.oex : null,
            updatedById: actorId,
          };
          if (!before || before.status !== data.status || !same(num(before.mark), data.mark) || !same(num(before.valuationMark), data.valuationMark)) externalChanged++;
          await tx.externalMark.upsert({ where: { cycleId_studentId_subjectId: base }, create: { ...base, ...data }, update: data });
        }
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'MARK_SHEET_UPLOADED',
            entity: 'exam_cycle',
            entityId: String(cycleId),
            details: { batchYear, branchId, rows: good.length, internalChanged, externalChanged, students: new Set(good.map((g) => g.studentId)).size },
          },
        });
      },
      { timeout: 120_000 },
    );
    return { ...result, imported: good.length };
  }

  /* ---------- helpers ---------- */

  private require(filter: MarkEntryFilter): { cycleId: number; batchYear: number; branchId: number } {
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) {
      throw new BadRequestException('Choose the exam cycle, batch and major first.');
    }
    return { cycleId: filter.cycleId, batchYear: filter.batchYear, branchId: filter.branchId };
  }

  /** Empty is null; something that is not a number is undefined. */
  private number(t: string): number | null | undefined {
    const v = t.trim();
    if (v === '') return null;
    return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined;
  }

  private round(n: number, decimals: number): number {
    const f = 10 ** decimals;
    return Math.round(n * f) / f;
  }

  /** Everything about the cycle, batch and branch the screen and the upload need, in one go. */
  private async context(cycleId: number, batchYear: number, branchId: number): Promise<Context> {
    const [cycle, branch] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: cycleId } }),
      this.prisma.programme.findUnique({ where: { id: branchId }, select: { code: true, shortName: true, name: true, kind: true } }),
    ]);
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    if (branch?.kind !== 'BRANCH') throw new BadRequestException('Choose a major (branch).');

    const rollStudents = await this.prisma.nominalRollStudent.findMany({
      // Only students who are still of this batch and branch: a student who moved is not matched by a stale roll.
      where: { roll: { cycleId, batchYear, branchId }, student: { academicYear: batchYear, branchId } },
      include: {
        student: { select: { id: true, registerNo: true, admissionNo: true, name: true } },
        subjects: { include: { subject: true } },
      },
    });
    const studentIds = rollStudents.map((r) => r.studentId);
    const subjectIds = [...new Set(rollStudents.flatMap((r) => r.subjects.map((s) => s.subjectId)))];
    const [timetable, dummies, attendance, internal, external, schemes, publication, special, decimals] = await Promise.all([
      this.prisma.examTimetableEntry.findMany({ where: { cycleId, subjectId: { in: subjectIds } }, select: { subjectId: true, qpCode: true } }),
      this.prisma.dummyNumber.findMany({ where: { cycleId, studentId: { in: studentIds } }, select: { studentId: true, qpCode: true, dummyNo: true } }),
      this.prisma.examAttendance.findMany({ where: { cycleId, studentId: { in: studentIds } }, select: { studentId: true, qpCode: true, present: true } }),
      this.prisma.internalMark.findMany({ where: { cycleId, studentId: { in: studentIds } } }),
      this.prisma.externalMark.findMany({ where: { cycleId, studentId: { in: studentIds } } }),
      this.prisma.semesterGradeScheme.findMany({ where: { effectiveFrom: { lte: batchYear } }, orderBy: { effectiveFrom: 'desc' }, take: 1, include: { bands: { orderBy: { marksFrom: 'desc' } } } }),
      this.prisma.resultPublication.findUnique({ where: { cycleId } }),
      this.specialGrades(),
      this.decimals(),
    ]);
    const qpOf = new Map(timetable.map((t) => [t.subjectId, t.qpCode]));
    const registrations: Registration[] = rollStudents.flatMap((rs) =>
      rs.subjects.map((ns) => ({
        studentId: rs.studentId,
        subjectId: ns.subjectId,
        kind: ns.kind,
        registerNo: rs.student.registerNo ?? rs.student.admissionNo,
        name: rs.student.name,
        subjectCode: ns.subject.code,
        subjectName: ns.subject.name,
        semesterNo: ns.subject.semesterNo,
        qpCode: qpOf.get(ns.subjectId) ?? '',
        scheme: markSheetScheme(ns.subject),
      })),
    );
    registrations.sort((a, b) => a.qpCode.localeCompare(b.qpCode) || a.subjectCode.localeCompare(b.subjectCode) || a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }));
    return {
      cycleId,
      batchYear,
      branchId,
      major: branch.code || branch.shortName || branch.name,
      majorNames: new Set([branch.code, branch.shortName, branch.name].filter(Boolean).map(lower)),
      registrations,
      dummyOf: new Map(dummies.map((d) => [key(d.studentId, d.qpCode), d.dummyNo])),
      attendanceOf: new Map(attendance.map((a) => [key(a.studentId, a.qpCode), a.present])),
      internalOf: new Map(internal.map((m) => [key(m.studentId, m.subjectId), m])),
      externalOf: new Map(external.map((m) => [key(m.studentId, m.subjectId), m])),
      bands: (schemes[0]?.bands ?? []).map((b) => ({ marksFrom: Number(b.marksFrom), marksTo: Number(b.marksTo), classification: b.classification, grade: b.grade, gradePoint: Number(b.gradePoint) })),
      special,
      decimals,
      published: publication?.published === true,
    };
  }

  /** The screen rows: the registrations of the papers chosen, with their stored marks and worked-out results. */
  private rows(ctx: Context, papers: PaperKind, qpCode: string): MarkEntryRow[] {
    return ctx.registrations
      .filter((r) => papers === 'BOTH' || (papers === 'REGULAR' ? r.kind !== 'ARREAR' : r.kind === 'ARREAR'))
      .filter((r) => qpCode === '' || r.qpCode === qpCode)
      .map((r) => {
        const k = key(r.studentId, r.subjectId);
        const i = ctx.internalOf.get(k);
        const e = ctx.externalOf.get(k);
        const cia: MarkCell = i ? { status: i.status, mark: num(i.mark) } : { status: 'NONE', mark: null };
        const moderation = e ? Number(e.moderationMarks) : 0;
        let external: ExternalCell = { status: 'NONE', mark: null };
        if (e && !(e.status === 'MARK' && e.mark === null)) external = { status: e.status, mark: num(e.mark) };
        const s = r.scheme;
        const computed = computeResult(
          { internalMax: s.ciaMax, internalMin: s.ciaMin, externalMax: s.eseMax, externalMin: s.eseMin, totalMax: s.totMax, totalMin: s.totMin },
          cia,
          external,
          moderation,
          ctx.bands,
          ctx.special,
        );
        const val = num(e?.valuationMark ?? null);
        const oex = num(e?.onlineExamMark ?? null);
        const valMark = external.status === 'ABSENT' ? 'AB' : external.status === 'WITHHELD' ? 'WH' : val === null ? '' : val.toFixed(ctx.decimals === 0 ? 0 : ctx.decimals);
        const ciaMark = cia.status === 'ABSENT' ? 'AB' : cia.status === 'SHORTAGE' ? 'AS' : cia.mark === null ? '' : cia.mark.toFixed(ctx.decimals);
        return {
          ...s,
          studentId: r.studentId,
          subjectId: r.subjectId,
          dummyNo: ctx.dummyOf.get(key(r.studentId, r.qpCode)) ?? null,
          registerNo: r.registerNo,
          name: r.name,
          batchYear: ctx.batchYear,
          major: ctx.major,
          qpCode: r.qpCode,
          subjectCode: r.subjectCode,
          subjectName: r.subjectName,
          kind: r.kind,
          semesterNo: r.semesterNo,
          ciaMark,
          oexMark: oex,
          valMark,
          conMark: val === null ? null : Math.round((val + (oex ?? 0)) * 100) / 100,
          eseMark: external.status === 'MARK' ? external.mark : null,
          moderation,
          totMark: computed.total,
          result: computed.result,
          grade: computed.grade,
          gradePoint: computed.gradePoint,
        };
      });
  }

  /** The rows of the first sheet with a Register Number column, as text by column. Every column of the layout must be there. */
  private async read(buffer: Buffer): Promise<{ rows: { row: number; get: (c: Column) => string }[]; ignoredColumns: string[] }> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('That file could not be read. Upload an Excel workbook (.xlsx).');
    }
    for (const sheet of workbook.worksheets) {
      const headers = new Map<string, number>();
      const raw: string[] = [];
      sheet.getRow(1).eachCell((cell, col) => {
        const name = cellText(cell.value);
        raw[col] = name;
        headers.set(norm(name), col);
      });
      if (!COLUMNS.register.some((n) => headers.has(n))) continue;
      const colOf = {} as Record<Column, number>;
      const missing: string[] = [];
      for (const c of Object.keys(COLUMNS) as Column[]) {
        const at = COLUMNS[c].map((n) => headers.get(n)).find((v) => v !== undefined);
        if (at === undefined) missing.push(LABEL[c]);
        else colOf[c] = at;
      }
      if (missing.length > 0) throw new BadRequestException(`The sheet "${sheet.name}" is missing these columns: ${missing.join(', ')}. Use the sheet from Export or the template.`);
      const used = new Set(Object.values(colOf));
      const ignoredColumns = [...headers.entries()].filter(([n, col]) => !used.has(col) && !KNOWN_EXTRA.has(n)).map(([, col]) => raw[col] ?? '');
      const rows: { row: number; get: (c: Column) => string }[] = [];
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const get = (c: Column) => cellText(row.getCell(colOf[c]).value);
        if (get('register') === '' && get('subCode') === '' && get('valMark') === '') return;
        rows.push({ row: rowNumber, get });
      });
      if (rows.length > 10_000) throw new BadRequestException('A sheet can hold up to 10000 rows.');
      return { rows, ignoredColumns };
    }
    throw new BadRequestException('The workbook needs a header row with the columns of the mark sheet, starting with "Register Number". Use the sheet from Export or the template.');
  }

  private async specialGrades(): Promise<SpecialGrades> {
    return {
      absent: text(await this.settings.get('exam.grade.absent'), 'UA'),
      reappear: text(await this.settings.get('exam.grade.reappear'), 'U'),
      withheld: text(await this.settings.get('exam.grade.withheld'), 'WH'),
    };
  }

  private async decimals(): Promise<number> {
    const value = await this.settings.get('exam.decimals.marks');
    return typeof value === 'number' && value >= 0 && value <= 2 ? value : 0;
  }
}
