import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  EXTERNAL_VALUATION_CHOICES,
  SUBJECT_COMPONENTS,
  SUBJECT_IMPORT_REQUIRED,
  emptySubject,
  parseLtpc,
  subjectCreateSchema,
  type SubjectCategory,
  type SubjectCreateInput,
  type SubjectImportResult,
  type SubjectImportRowResult,
} from '@ems/shared';
import { cellText, norm, resolveBranch, type ImportBranch } from '../common/import-helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { canonicalBranches } from '../lookups/branches.js';
import { fieldsData, outcomeRows, staffRows } from './subjects.service.js';

/* ---------- column names ---------- */

type Field =
  | 'year' | 'major' | 'semesterNo' | 'serialNo' | 'partNo' | 'paperNo' | 'component' | 'code' | 'name' | 'aliasName'
  | 'department' | 'board' | 'subjectType' | 'category'
  | 'internalMax' | 'internalMin' | 'externalMax' | 'externalMin' | 'totalMax' | 'totalMin' | 'onlineExamMax'
  | 'ltpc' | 'credits' | 'valuateTo' | 'examFee' | 'valuationMode' | 'arrearFee' | 'regulation' | 'reattempt' | 'ignoreInSemester'
  | 'staff' | 'prescribedHours' | 'labExperiments' | 'lectureHours' | 'tutorialHours' | 'practicalHours';

const FIXED: Record<Field, string[]> = {
  year: ['year', 'academicyear', 'acyear', 'batch'],
  major: ['major', 'branch', 'branchcode', 'programmecode', 'course', 'programme'],
  semesterNo: ['semesterno', 'semester', 'sem', 'semno'],
  serialNo: ['subjectorderno', 'orderno', 'serialno', 'slno', 'sno', 'order'],
  partNo: ['partno', 'part'],
  paperNo: ['paperno', 'paper'],
  component: ['component', 'components', 'subjectcomponent'],
  code: ['code', 'subjectcode', 'coursecode'],
  name: ['name', 'subjectname', 'coursename', 'coursetitle', 'title'],
  aliasName: ['aliasname', 'alias', 'shortname'],
  department: ['department', 'dept'],
  board: ['board'],
  subjectType: ['subjecttype'],
  category: ['papertype', 'category', 'coursetype', 'subjectcategory'],
  internalMax: [], internalMin: [], externalMax: [], externalMin: [], totalMax: [], totalMin: [],
  onlineExamMax: ['oexmaximum', 'oexmax', 'onlineexammax', 'onlineexammaximum', 'oex'],
  // The old "Credit" column is not read: L, T, P and C come from the LTPC code (or their own columns).
  ltpc: ['ltpc', 'ltpccode', 'ltpccredits'],
  credits: ['c', 'creditsc'],
  valuateTo: ['valuateto', 'valuedoutof', 'externalvaluation'],
  examFee: ['fees', 'fee', 'examfee'],
  valuationMode: ['valuation', 'valuationmode'],
  arrearFee: ['arrearfees', 'arrearfee'],
  regulation: ['regulationyear', 'regulation'],
  reattempt: ['reattemptrepeatsin', 'reattempt'],
  ignoreInSemester: ['ignoreinthissem', 'ignoreinsem', 'ignoreinsemester'],
  staff: ['handlingstaffs', 'handlingstaff', 'staff'],
  prescribedHours: ['prescribedhours'],
  labExperiments: ['numberofexperiments', 'experiments', 'labexperiments'],
  lectureHours: ['lecturehours', 'lecture', 'l'],
  tutorialHours: ['tutorialhours', 'tutorial', 't'],
  practicalHours: ['practicalhours', 'practical', 'p'],
};

/**
 * Institutions name the marks differently: CIA, CA, IA, Internal ... and ESE, External, End Sem ...
 * The database keeps one neutral meaning (internal / external / total); every one of these maps onto it.
 */
const MARK_PREFIXES = {
  internal: ['cia', 'ca', 'ia', 'ce', 'cae', 'int', 'internal', 'continuousassessment', 'internalassessment', 'sessional'],
  external: ['ese', 'ext', 'external', 'ee', 'ue', 'se', 'sem', 'endsem', 'endsemester', 'semesterexam', 'universityexam', 'externalexam'],
  total: ['tot', 'total', 'overall'],
} as const;
const MAX_SUFFIX = ['max', 'maximum', 'maxmarks', 'maxmark'];
const MIN_SUFFIX = ['min', 'minimum', 'minmarks', 'minmark', 'passmark', 'passmarks', 'minpass'];

type MarkKind = keyof typeof MARK_PREFIXES;
const MARK_FIELD: Record<MarkKind, { max: Field; min: Field }> = {
  internal: { max: 'internalMax', min: 'internalMin' },
  external: { max: 'externalMax', min: 'externalMin' },
  total: { max: 'totalMax', min: 'totalMin' },
};

interface ColumnMap {
  fields: Map<Field, number>;
  outcomes: Map<number, { po?: number; bt?: number }>;
  ignored: string[];
}

function buildAliasIndex(captions: Record<MarkKind, string[]>): Map<string, Field> {
  const index = new Map<string, Field>();
  for (const [field, names] of Object.entries(FIXED) as [Field, string[]][]) for (const n of names) index.set(n, field);
  for (const kind of ['internal', 'external', 'total'] as const) {
    const prefixes = [...MARK_PREFIXES[kind], ...captions[kind].map(norm)].filter(Boolean);
    for (const prefix of prefixes) {
      for (const s of MAX_SUFFIX) {
        index.set(prefix + s, MARK_FIELD[kind].max);
        index.set(s + prefix, MARK_FIELD[kind].max);
      }
      for (const s of MIN_SUFFIX) {
        index.set(prefix + s, MARK_FIELD[kind].min);
        index.set(s + prefix, MARK_FIELD[kind].min);
      }
    }
  }
  return index;
}

function mapColumns(headers: string[], index: Map<string, Field>): ColumnMap {
  const map: ColumnMap = { fields: new Map(), outcomes: new Map(), ignored: [] };
  headers.forEach((raw, col) => {
    const key = norm(raw);
    if (!key) return;
    const outcome = /^co(\d{1,2})(po|pos|pomapping|bt|btlevel)$/.exec(key);
    if (outcome) {
      const no = Number(outcome[1]);
      const slot = map.outcomes.get(no) ?? {};
      if (outcome[2]!.startsWith('po')) slot.po = col;
      else slot.bt = col;
      map.outcomes.set(no, slot);
      return;
    }
    const field = index.get(key);
    if (field && !map.fields.has(field)) map.fields.set(field, col);
    else map.ignored.push(raw.trim());
  });
  return map;
}

/* ---------- cell values ---------- */

const CATEGORY_NAMES: Record<string, SubjectCategory> = {
  theory: 'THEORY',
  practical: 'PRACTICAL',
  lab: 'PRACTICAL',
  laboratory: 'PRACTICAL',
  theorycumpractical: 'THEORY_CUM_PRACTICAL',
  integrated: 'THEORY_CUM_PRACTICAL',
  internship: 'INTERNSHIP',
  inplant: 'INTERNSHIP',
  softskill: 'INTERNSHIP',
  project: 'PROJECT_VIVA',
  projectviva: 'PROJECT_VIVA',
  viva: 'PROJECT_VIVA',
  vivavoce: 'PROJECT_VIVA',
  extension: 'EXTENSION',
  extensionactivities: 'EXTENSION',
  swayam: 'SWAYAM',
  nptel: 'SWAYAM',
  nptelswayam: 'SWAYAM',
  mooc: 'SWAYAM',
};
/** Numeric paper types as the course list uses them, read from the sample: 0 theory, 1 lab, 2 internship, 3 project, 5 integrated. */
const CATEGORY_CODES: Record<string, SubjectCategory> = {
  '0': 'THEORY',
  '1': 'PRACTICAL',
  '2': 'INTERNSHIP',
  '3': 'PROJECT_VIVA',
  '5': 'THEORY_CUM_PRACTICAL',
};

const COMPONENT_BY_NAME = new Map(SUBJECT_COMPONENTS.map((c) => [c.toLowerCase(), c]));

const YES = new Set(['1', 'y', 'yes', 'true']);
const NO = new Set(['', '0', 'n', 'no', 'false']);

/* ---------- the service ---------- */

interface Lookups {
  branches: ImportBranch[];
  /** Setup → Entity Setting: a row may only use a batch and regulation from these lists. */
  batches: Set<number>;
  regulations: Set<string>;
  boards: Map<string, number>;
  departments: Map<string, number>;
  staff: Map<string, number>;
}

interface Parsed {
  row: number;
  result: SubjectImportRowResult;
  input: SubjectCreateInput | null;
  newBoard: string | null;
  newDepartment: string | null;
}

/** Says why a file could not be opened, so the person knows what to fix. */
function unreadableReason(file: Buffer, error: unknown): string {
  const head = file.subarray(0, 4);
  if (file.length === 0) return 'The file is empty. Save the workbook in Excel and choose it again.';
  // An old Excel (.xls) file keeps its extension when renamed to .xlsx but is not a zip package.
  if (head.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) {
    return 'This is an old Excel (.xls) file. Open it in Excel and use Save As → Excel Workbook (.xlsx), then upload that.';
  }
  if (!(head[0] === 0x50 && head[1] === 0x4b)) {
    return 'This is not an Excel workbook (it may be a CSV or text file renamed to .xlsx). Open it in Excel and use Save As → Excel Workbook (.xlsx).';
  }
  const detail = error instanceof Error ? error.message : String(error);
  return `That file could not be read (${detail.slice(0, 120)}). Open it in Excel, save it again as Excel Workbook (.xlsx) and upload that copy.`;
}

@Injectable()
export class SubjectImportService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the workbook, checks every row and, unless dryRun, saves them together. By default nothing is saved when any row
   * has an error; with skipInvalid the correct rows are saved and the others are left out.
   */
  async run(file: Buffer, dryRun: boolean, actorId: number, skipInvalid = false): Promise<SubjectImportResult> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file as unknown as ArrayBuffer);
    } catch (error) {
      throw new BadRequestException(unreadableReason(file, error));
    }
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount < 2) throw new BadRequestException('The workbook has no rows to import.');

    const [lookups, captions] = await Promise.all([this.loadLookups(), this.loadCaptions()]);
    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) headers[c - 1] = cellText(headerRow.getCell(c).value);
    const columns = mapColumns(headers, buildAliasIndex(captions));

    const missing = [
      ...(columns.fields.has('year') ? [] : ['Year']),
      ...(columns.fields.has('major') ? [] : ['Major (the branch code)']),
      ...(columns.fields.has('semesterNo') ? [] : ['SemesterNo']),
      ...(columns.fields.has('code') ? [] : ['Code']),
      ...(columns.fields.has('name') ? [] : ['Name']),
    ];
    if (missing.length > 0) {
      throw new BadRequestException(
        `The first row must hold the column names. Missing: ${missing.join(', ')}. Required columns: ${SUBJECT_IMPORT_REQUIRED.join(', ')}.`,
      );
    }

    const parsed: Parsed[] = [];
    const used = [...columns.fields.values()];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      if (!used.some((col) => cellText(row.getCell(col + 1).value) !== '')) continue;
      const get = (field: Field) => {
        const col = columns.fields.get(field);
        return col === undefined ? '' : cellText(row.getCell(col + 1).value);
      };
      parsed.push(this.parseRow(r, get, row, columns, lookups));
    }
    if (parsed.length === 0) throw new BadRequestException('The workbook has no rows to import.');

    await this.markDuplicates(parsed);

    const rows = parsed.map((p) => p.result);
    const valid = rows.filter((r) => r.errors.length === 0).length;
    const base = { dryRun, total: rows.length, valid, ignoredColumns: columns.ignored, rows };
    if (dryRun || valid === 0 || (valid !== rows.length && !skipInvalid)) return { ...base, imported: 0 };

    await this.save(
      parsed.filter((p) => p.input),
      actorId,
    );
    return { ...base, imported: valid };
  }

  /* ---------- one row ---------- */

  private parseRow(rowNo: number, get: (f: Field) => string, row: ExcelJS.Row, columns: ColumnMap, lookups: Lookups): Parsed {
    const errors: string[] = [];
    const notes: string[] = [];
    const result: SubjectImportRowResult = { row: rowNo, code: get('code'), name: get('name'), target: '', errors, notes };
    const fail = (message: string) => errors.push(message);

    const num = (field: Field, label: string): number | null => {
      const text = get(field);
      if (text === '') return null;
      const n = Number(text);
      if (!Number.isFinite(n)) {
        fail(`${label}: "${text}" is not a number.`);
        return null;
      }
      return n;
    };
    const whole = (field: Field, label: string): number | null => {
      const n = num(field, label);
      if (n !== null && !Number.isInteger(n)) {
        fail(`${label}: "${get(field)}" must be a whole number.`);
        return null;
      }
      return n;
    };

    const year = whole('year', 'Year');
    if (get('year') === '') fail('Year is empty.');
    else if (year !== null && !lookups.batches.has(year)) fail(`Year: batch ${year} is not in the list of batches. Add it under Setup → Entity Setting first.`);

    // Branch: the Major column holds the branch code (or, failing that, its name).
    let branchId: number | null = null;
    const major = resolveBranch(lookups.branches, get('major'));
    if ('error' in major) fail(major.error);
    else {
      branchId = major.branch.id;
      result.target = `${year ?? '?'} · ${major.branch.name} (${major.branch.code})`;
    }

    const input = emptySubject();
    input.semesterNo = whole('semesterNo', 'SemesterNo');
    input.serialNo = whole('serialNo', 'Subject order no');
    input.partNo = whole('partNo', 'PartNo');
    input.paperNo = get('paperNo');
    input.code = get('code');
    input.name = get('name').replace(/\s+/g, ' ');
    input.aliasName = get('aliasName');
    input.regulation = get('regulation');
    if (input.regulation !== '' && !lookups.regulations.has(input.regulation)) {
      fail(`Regulation: "${input.regulation}" is not in the list of regulations. Use a regulation year from Setup → Entity Setting, or leave it empty.`);
    }
    input.prescribedHours = whole('prescribedHours', 'PrescribedHours');
    input.labExperiments = whole('labExperiments', 'Number of experiments');
    input.internalMax = whole('internalMax', 'Internal maximum');
    input.internalMin = whole('internalMin', 'Internal minimum');
    input.externalMax = whole('externalMax', 'External maximum');
    input.externalMin = whole('externalMin', 'External minimum');
    input.totalMax = whole('totalMax', 'Total maximum');
    input.totalMin = whole('totalMin', 'Total minimum');
    input.onlineExamMax = whole('onlineExamMax', 'Online exam maximum') ?? 0;
    input.credits = num('credits', 'C (credits)');
    input.examFee = num('examFee', 'Fees');
    input.arrearFee = num('arrearFee', 'Arrear fees');
    input.lectureHours = num('lectureHours', 'Lecture hours');
    input.tutorialHours = num('tutorialHours', 'Tutorial hours');
    input.practicalHours = num('practicalHours', 'Practical hours');
    const ltpcText = get('ltpc');
    if (ltpcText !== '') {
      const code = parseLtpc(ltpcText);
      if (!code) fail(`LTPC: "${ltpcText}" must be four numbers such as 3-0-2-4 (lecture, tutorial, practical, credits).`);
      else {
        input.lectureHours = code.l;
        input.tutorialHours = code.t;
        input.practicalHours = code.p;
        input.credits = code.c;
      }
    }
    input.valuationMode = whole('valuationMode', 'Valuation') ?? 1;

    const ignore = get('ignoreInSemester').toLowerCase();
    if (YES.has(ignore)) input.ignoreInSemester = true;
    else if (!NO.has(ignore)) fail(`IgnoreInThisSem: "${get('ignoreInSemester')}" must be 0 or 1 (or yes / no).`);

    // Total maximum follows internal + external when the sheet leaves it out.
    if (input.totalMax === null && input.internalMax !== null && input.externalMax !== null) {
      input.totalMax = input.internalMax + input.externalMax;
    }

    // Subject type: 0 / COMMON, 1 / OPTIONAL.
    const type = get('subjectType').toLowerCase();
    if (type === '' || type === '0' || type === 'common') input.subjectType = 'COMMON';
    else if (type === '1' || type === 'optional') input.subjectType = 'OPTIONAL';
    else fail(`SubjectType: "${get('subjectType')}" must be COMMON (0) or OPTIONAL (1).`);

    // Paper type / category.
    const cat = get('category');
    if (cat === '') input.category = 'THEORY';
    else {
      const found = CATEGORY_CODES[cat] ?? CATEGORY_NAMES[norm(cat)];
      if (found) input.category = found;
      else fail(`PaperType: "${cat}" is not recognised. Use THEORY, THEORY CUM PRACTICAL, PRACTICAL, INTERNSHIP, PROJECT, EXTENSION or NPTEL/SWAYAM (or 0, 5, 1, 2, 3).`);
    }

    // External valuation: 1 means "Ext. max."; otherwise the marks the paper is valued out of.
    const valuateTo = num('valuateTo', 'ValuateTo');
    if (valuateTo === null || valuateTo === 1) input.externalValuationMax = null;
    else if ((EXTERNAL_VALUATION_CHOICES as readonly number[]).includes(valuateTo)) input.externalValuationMax = valuateTo;
    else fail(`ValuateTo: ${valuateTo} must be 1 (Ext. max.) or one of ${EXTERNAL_VALUATION_CHOICES.join(', ')}.`);

    // Reattempt: A = every semester, R = respective odd / even semester.
    const reattempt = get('reattempt').toLowerCase().replace(/[^a-z]/g, '');
    if (['', 'a', 'all', 'every', 'everysemester', 'everysem'].includes(reattempt)) input.reattempt = 'EVERY_SEMESTER';
    else if (['r', 'o', 'respective', 'respectiveoddeven', 'oddeven'].includes(reattempt)) input.reattempt = 'RESPECTIVE_ODD_EVEN';
    else fail(`ReAttemptRepeatsIn: "${get('reattempt')}" must be A (every semester) or R (respective odd / even semester).`);

    // Components: names, or the 1-based position in the component list.
    for (const token of get('component').split(/[\s,;/|]+/).filter(Boolean)) {
      const byPosition = /^\d+$/.test(token) ? SUBJECT_COMPONENTS[Number(token) - 1] : undefined;
      const component = byPosition ?? COMPONENT_BY_NAME.get(token.toLowerCase());
      if (!component) fail(`Component: "${token}" is not one of ${SUBJECT_COMPONENTS.map((c, i) => `${i + 1}=${c}`).join(', ')}.`);
      else if (!input.components.includes(component)) input.components.push(component);
    }

    // Board and department by name; a new name is added to the list when the import is saved.
    let newBoard: string | null = null;
    let newDepartment: string | null = null;
    const board = get('board');
    if (board) {
      const id = lookups.boards.get(board.toLowerCase());
      if (id === undefined) {
        newBoard = board;
        notes.push(`Board "${board}" will be added to the list.`);
      } else input.boardId = id;
    }
    const department = get('department');
    if (department) {
      const id = lookups.departments.get(department.toLowerCase());
      if (id === undefined) {
        newDepartment = department;
        notes.push(`Department "${department}" will be added to the list.`);
      } else input.departmentId = id;
    }

    // Handling staff: "login:section; login:section" (the section is optional).
    for (const part of get('staff').split(/[;\n]+/).map((p) => p.trim()).filter(Boolean)) {
      const [who = '', section = ''] = part.split(':').map((x) => x.trim());
      const staffId = lookups.staff.get(who.toLowerCase());
      if (staffId === undefined) fail(`HandlingStaffs: no active staff with login id or code "${who}".`);
      else input.handlingStaff.push({ staffId, section });
    }

    // Outcomes: CO1POs, CO2POs ... (and CO1BT ... when present). Trailing commas are dropped.
    const text = (col: number | undefined) => (col === undefined ? '' : cellText(row.getCell(col + 1).value));
    const numbers = [...columns.outcomes.keys()].sort((a, b) => a - b);
    const last = numbers.filter((n) => {
      const slot = columns.outcomes.get(n)!;
      return text(slot.po) !== '' || text(slot.bt) !== '';
    }).at(-1);
    for (let n = 1; last !== undefined && n <= last; n++) {
      const slot = columns.outcomes.get(n) ?? {};
      input.outcomes.push({
        poMapping: text(slot.po).replace(/\s*,\s*/g, ',').replace(/^,+|,+$/g, ''),
        btLevel: text(slot.bt).toUpperCase(),
      });
    }

    let parsed: SubjectCreateInput | null = null;
    if (errors.length === 0 && branchId !== null && year !== null) {
      const check = subjectCreateSchema.safeParse({ ...input, academicYear: year, branchId });
      if (check.success) parsed = check.data;
      else for (const issue of check.error.issues) fail(issue.message);
    }
    return { row: rowNo, result, input: errors.length === 0 ? parsed : null, newBoard, newDepartment };
  }

  /** The same year + branch + code twice in the file, or already saved, is an error on the later row. */
  private async markDuplicates(parsed: Parsed[]): Promise<void> {
    const seen = new Map<string, number>();
    const candidates = parsed.filter((p) => p.input);
    for (const p of candidates) {
      const key = `${p.input!.academicYear}|${p.input!.branchId}|${p.input!.code}`;
      const first = seen.get(key);
      if (first !== undefined) p.result.errors.push(`Row ${first} already has this code for the same year and branch.`);
      else seen.set(key, p.row);
    }
    if (candidates.length > 0) {
      const existing = await this.prisma.subject.findMany({
        where: {
          academicYear: { in: [...new Set(candidates.map((p) => p.input!.academicYear))] },
          branchId: { in: [...new Set(candidates.map((p) => p.input!.branchId))] },
          code: { in: [...new Set(candidates.map((p) => p.input!.code))] },
        },
        select: { academicYear: true, branchId: true, code: true },
      });
      const have = new Set(existing.map((e) => `${e.academicYear}|${e.branchId}|${e.code}`));
      for (const p of candidates) {
        if (have.has(`${p.input!.academicYear}|${p.input!.branchId}|${p.input!.code}`)) {
          p.result.errors.push('This code is already saved for this year and branch.');
        }
      }
    }
    for (const p of parsed) if (p.result.errors.length > 0) p.input = null;
  }

  private async save(parsed: Parsed[], actorId: number): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const boards = new Map<string, number>();
        const departments = new Map<string, number>();
        const resolve = async (list: 'board' | 'department', name: string) => {
          const cache = list === 'board' ? boards : departments;
          const key = name.toLowerCase();
          const hit = cache.get(key);
          if (hit !== undefined) return hit;
          const created = list === 'board' ? await tx.board.create({ data: { name } }) : await tx.department.create({ data: { name } });
          await tx.auditLog.create({
            data: { userId: actorId, action: `${list.toUpperCase()}_CREATED`, entity: list, entityId: String(created.id), details: { name, via: 'subject import' } },
          });
          cache.set(key, created.id);
          return created.id;
        };
        for (const p of parsed) {
          const input = p.input!;
          if (p.newBoard) input.boardId = await resolve('board', p.newBoard);
          if (p.newDepartment) input.departmentId = await resolve('department', p.newDepartment);
          await tx.subject.create({
            data: {
              academicYear: input.academicYear,
              branchId: input.branchId,
              ...fieldsData(input),
              handlingStaff: { create: staffRows(input) },
              outcomes: { create: outcomeRows(input) },
            },
          });
        }
        await tx.auditLog.create({
          data: { userId: actorId, action: 'SUBJECTS_IMPORTED', entity: 'subject', entityId: 'import', details: { count: parsed.length } },
        });
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }

  /* ---------- lookups ---------- */

  private async loadLookups(): Promise<Lookups> {
    const [programmes, boards, departments, staff, batches, regulations] = await Promise.all([
      this.prisma.programme.findMany({ select: { id: true, parentId: true, kind: true, code: true, name: true } }),
      this.prisma.board.findMany(),
      this.prisma.department.findMany(),
      this.prisma.staff.findMany({ where: { status: 'ACTIVE' }, select: { id: true, loginId: true, code: true } }),
      this.prisma.batch.findMany({ select: { year: true } }),
      this.prisma.regulation.findMany({ select: { year: true } }),
    ]);
    // Each branch once: its yearly copies (one per academic year) are the same branch.
    const branches = canonicalBranches(programmes).map((b) => ({ id: b.id, code: b.code, name: b.name, path: [...b.ancestors, b.name].join(' › ') }));
    const staffMap = new Map<string, number>();
    for (const s of staff) {
      if (s.code) staffMap.set(s.code.toLowerCase(), s.id);
      if (s.loginId) staffMap.set(s.loginId.toLowerCase(), s.id);
    }
    return {
      branches,
      batches: new Set(batches.map((b) => b.year)),
      regulations: new Set(regulations.map((r) => String(r.year))),
      boards: new Map(boards.map((b) => [b.name.toLowerCase(), b.id])),
      departments: new Map(departments.map((d) => [d.name.toLowerCase(), d.id])),
      staff: staffMap,
    };
  }

  /** The marks captions set on programmes ("CIA", "CA", "ESE" ...) are also accepted as column prefixes. */
  private async loadCaptions(): Promise<Record<MarkKind, string[]>> {
    const rows = await this.prisma.programmeVersion.findMany({ select: { valuation: true } });
    const out: Record<MarkKind, Set<string>> = { internal: new Set(), external: new Set(), total: new Set() };
    for (const r of rows) {
      const v = (r.valuation ?? {}) as Partial<Record<MarkKind, { caption?: string }>>;
      for (const k of ['internal', 'external', 'total'] as const) {
        const caption = v[k]?.caption?.trim();
        if (caption) out[k].add(caption);
      }
    }
    return { internal: [...out.internal], external: [...out.external], total: [...out.total] };
  }

  /* ---------- template ---------- */

  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Subjects');
    const headers = [
      'Year', 'Major', 'SemesterNo', 'SubjectOrderNo', 'PartNo', 'PaperNo', 'Component', 'Code', 'Name', 'AliasName',
      'Department', 'Board', 'SubjectType', 'PaperType', 'InternalMaximum', 'InternalMinimum', 'ExternalMaximum',
      'ExternalMinimum', 'OnlineExamMaximum', 'TotalMinimum', 'LTPC', 'ValuateTo', 'Fees', 'Valuation', 'ArrearFees',
      'RegulationYear', 'ReAttemptRepeatsIn', 'IgnoreInThisSem', 'HandlingStaffs', 'PrescribedHours', 'NumberOfExperiments',
      'CO1POs', 'CO2POs', 'CO3POs', 'CO4POs', 'CO5POs', 'CO6POs', 'CO7POs',
    ];
    sheet.addRow(headers).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    headers.forEach((h, i) => {
      sheet.getColumn(i + 1).width = Math.max(12, h.length + 3);
    });

    const help = workbook.addWorksheet('How to fill');
    const lines: [string, string][] = [
      ['Year', 'Academic year, for example 2024.'],
      ['Major', 'The branch code, exactly as on Programmes & Branches.'],
      ['SemesterNo / SubjectOrderNo / PartNo / PaperNo', 'Numbers. SubjectOrderNo sets the order inside the semester.'],
      ['Component', `Component names (CORE, ENG ...) or their position in the list: ${SUBJECT_COMPONENTS.map((c, i) => `${i + 1}=${c}`).join(', ')}. Separate several with commas.`],
      ['Code / Name', 'Required. A code can be used once per year and branch.'],
      ['Department / Board', 'Names. A name not yet in the list is added when the file is imported.'],
      ['SubjectType', '0 = Common, 1 = Optional.'],
      ['PaperType', 'THEORY / PRACTICAL / THEORY CUM PRACTICAL / INTERNSHIP / PROJECT / EXTENSION / NPTEL/SWAYAM, or 0 = theory, 1 = practical, 2 = internship, 3 = project / viva, 5 = theory cum practical.'],
      ['Marks columns', 'Internal and external marks go in InternalMaximum / InternalMinimum / ExternalMaximum / ExternalMinimum. Your own names work too: CIAMaximum, CAMax, IAMin, ESEMaximum, ExtMin, EndSemMax ... and the captions set on Programmes & Branches. TotalMaximum is worked out as internal + external when left out.'],
      ['LTPC', 'Lecture, tutorial, practical hours and credits as one code, for example 3-0-2-4 (spaces, commas or slashes also work). Leave empty if not known. Separate L, T, P and C columns work too.'],
      ['OnlineExamMaximum', 'Marks taken off the external valuation for the online part. Leave 0 if none.'],
      ['ValuateTo', `1 = valued out of the external maximum; or the marks it is valued out of: ${EXTERNAL_VALUATION_CHOICES.join(', ')}.`],
      ['Valuation', 'Valuation mode, default 1.'],
      ['Fees / ArrearFees', 'Required. Exam fee and arrear fee amounts; these are the only source of what a paper costs. Enter 0 for a course with no fee.'],
      ['ReAttemptRepeatsIn', 'A = every semester, R = respective odd / even semester.'],
      ['IgnoreInThisSem', '0 = no, 1 = yes.'],
      ['HandlingStaffs', 'login-id:section pairs separated by semicolons, for example t.kumar:A; s.devi:B.'],
      ['CO1POs ... CO7POs', 'Programme outcomes each course outcome maps to, for example 1,2,3. Add CO1BT ... columns for the BT level (K1 to K6).'],
    ];
    help.addRow(['Column', 'What to enter']).font = { bold: true };
    for (const l of lines) help.addRow(l);
    help.getColumn(1).width = 40;
    help.getColumn(2).width = 120;
    help.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
