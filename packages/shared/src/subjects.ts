import { z } from 'zod';

/* ---------- fixed choices ---------- */

export const SUBJECT_TYPES = [
  { value: 'COMMON', label: 'Common' },
  { value: 'OPTIONAL', label: 'Optional' },
] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number]['value'];

export const SUBJECT_CATEGORIES = [
  { value: 'THEORY', label: 'Theory' },
  { value: 'PRACTICAL', label: 'Practical' },
  { value: 'THEORY_CUM_PRACTICAL', label: 'Theory cum practical' },
  { value: 'INTERNSHIP', label: 'Internship / inplant / soft skill' },
  { value: 'PROJECT_VIVA', label: 'Project / viva voce' },
  { value: 'EXTENSION', label: 'Extension activities (no marks)' },
  { value: 'SWAYAM', label: 'NPTEL/SWAYAM (online course)' },
] as const;
export type SubjectCategory = (typeof SUBJECT_CATEGORIES)[number]['value'];

export const REATTEMPT_RULES = [
  { value: 'EVERY_SEMESTER', label: 'Every semester' },
  { value: 'RESPECTIVE_ODD_EVEN', label: 'Respective odd / even semester' },
] as const;
export type ReattemptRule = (typeof REATTEMPT_RULES)[number]['value'];

/** Class sections a staff member can handle a subject for. */
export const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;

/** One row of "Handling staff details". */
export interface HandlingStaffRow {
  staffId: number | null;
  section: string;
}

/** Bloom's taxonomy (BT) levels offered for a course outcome. */
export const BT_LEVELS = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6'] as const;

/** One course outcome row: CO1, CO2, ... are numbered by their order. */
export interface OutcomeRow {
  poMapping: string;
  btLevel: string;
}

/** Marks an external paper can be valued out of. "Ext. max." (null) means the external maximum itself. */
export const EXTERNAL_VALUATION_CHOICES = [100, 80, 75, 70, 65, 60, 55, 50, 45, 40] as const;

/**
 * Subject components seen in the walkthrough. The college has not yet given the full list or what
 * each abbreviation means, so this list is meant to be extended.
 */
export const SUBJECT_COMPONENTS = [
  'LNG', 'ENG', 'CORE', 'IDC', 'ITDC', 'AOC', 'TDC',
  'EVS', 'CC', 'LOF', 'CCA', 'EXA', 'SFA', 'ALC',
] as const;
export type SubjectComponent = (typeof SUBJECT_COMPONENTS)[number];

/** A subject marked ALC in its classification does not add its credits to the CGPA. */
export function countsInCgpa(components: readonly string[]): boolean {
  return !components.includes('ALC');
}

/* ---------- L-T-P-C ---------- */

/** Lecture, tutorial, practical hours and credits as one code, for example "3-0-2-4". Null until all four are known. */
export function formatLtpc(l: number | null, t: number | null, p: number | null, c: number | null): string | null {
  return l === null || t === null || p === null || c === null ? null : [l, t, p, c].join('-');
}

/** Reads "3-0-2-4", "3 0 2 4", "3,0,2,4", "3/0/2/4" or "3:0:2:4" (decimals allowed, like 1.5). Returns null when it is not four numbers. */
export function parseLtpc(text: string): { l: number; t: number; p: number; c: number } | null {
  const parts = text.trim().split(/[\s,;:/|-]+/).filter(Boolean);
  if (parts.length !== 4 || !parts.every((x) => /^\d+(\.\d+)?$/.test(x))) return null;
  const [l, t, p, c] = parts.map(Number) as [number, number, number, number];
  return { l, t, p, c };
}

/* ---------- the subject record, as the form edits it ---------- */

export interface SubjectFields {
  semesterNo: number | null;
  partNo: number | null;
  serialNo: number | null;
  paperNo: string;
  code: string;
  aliasName: string;
  name: string;
  subjectType: SubjectType;
  regulation: string;
  category: SubjectCategory;
  prescribedHours: number | null;
  labExperiments: number | null;
  components: SubjectComponent[];
  internalMax: number | null;
  internalMin: number | null;
  externalMax: number | null;
  externalMin: number | null;
  totalMax: number | null;
  totalMin: number | null;
  /** null = "Ext. max." */
  externalValuationMax: number | null;
  onlineExamMax: number;
  valuationMode: number;
  ignoreInSemester: boolean;
  lectureHours: number | null;
  tutorialHours: number | null;
  practicalHours: number | null;
  credits: number | null;
  examFee: number | null;
  arrearFee: number | null;
  reattempt: ReattemptRule;
  handlingStaff: HandlingStaffRow[];
  outcomes: OutcomeRow[];
  boardId: number | null;
  departmentId: number | null;
}

export function emptySubject(): SubjectFields {
  return {
    semesterNo: null,
    partNo: null,
    serialNo: null,
    paperNo: '',
    code: '',
    aliasName: '',
    name: '',
    subjectType: 'COMMON',
    regulation: '',
    category: 'THEORY',
    prescribedHours: null,
    labExperiments: null,
    components: [],
    internalMax: null,
    internalMin: null,
    externalMax: null,
    externalMin: null,
    totalMax: null,
    totalMin: null,
    externalValuationMax: null,
    onlineExamMax: 0,
    valuationMode: 1,
    ignoreInSemester: false,
    lectureHours: null,
    tutorialHours: null,
    practicalHours: null,
    credits: null,
    examFee: null,
    arrearFee: null,
    reattempt: 'EVERY_SEMESTER',
    handlingStaff: [],
    outcomes: [],
    boardId: null,
    departmentId: null,
  };
}

/* ---------- validation ---------- */

const wholeNumber = (label: string, max: number) =>
  z
    .number({ error: `Enter ${label} as a number` })
    .int({ error: `${label} must be a whole number` })
    .min(0, { error: `${label} cannot be negative` })
    .max(max, { error: `${label} cannot be more than ${max}` })
    .nullable();
const decimal = (label: string, max: number) =>
  z
    .number({ error: `Enter ${label} as a number` })
    .min(0, { error: `${label} cannot be negative` })
    .max(max, { error: `${label} cannot be more than ${max}` })
    .nullable();
/** A fee the subject must have. The type stays nullable (a new subject starts blank), but blank does not pass. Zero is allowed. */
const requiredFee = (label: string, name: string) =>
  decimal(label, 100_000_000).refine((v) => v !== null, { error: `Enter the ${name}` });
const text = (label: string, max: number) =>
  z.string().trim().max(max, { error: `${label} can be up to ${max} characters` });

export const subjectFieldsSchema = z
  .object({
    semesterNo: z
      .number({ error: 'Enter the semester number' })
      .int({ error: 'The semester must be a whole number' })
      .min(1, { error: 'The semester must be at least 1' })
      .max(20, { error: 'The semester cannot be more than 20' }),
    partNo: wholeNumber('Part number', 99),
    serialNo: wholeNumber('Serial number', 9999),
    paperNo: text('Paper number', 20),
    code: z.string().trim().min(1, { error: 'Enter the subject code' }).max(30, { error: 'The code can be up to 30 characters' }),
    aliasName: text('Alias name', 60),
    name: z.string().trim().min(1, { error: 'Enter the subject name' }).max(250, { error: 'The name can be up to 250 characters' }),
    subjectType: z.enum(['COMMON', 'OPTIONAL']),
    regulation: text('Regulation', 40),
    category: z.enum(['THEORY', 'PRACTICAL', 'THEORY_CUM_PRACTICAL', 'INTERNSHIP', 'PROJECT_VIVA', 'EXTENSION', 'SWAYAM']),
    prescribedHours: wholeNumber('Prescribed hours', 1000),
    labExperiments: wholeNumber('Number of experiments', 100),
    components: z.array(z.enum(SUBJECT_COMPONENTS)),
    internalMax: wholeNumber('Internal maximum', 1000),
    internalMin: wholeNumber('Internal minimum', 1000),
    externalMax: wholeNumber('External maximum', 1000),
    externalMin: wholeNumber('External minimum', 1000),
    totalMax: wholeNumber('Total maximum', 1000),
    totalMin: wholeNumber('Total minimum', 1000),
    externalValuationMax: z
      .number({ error: 'Choose the external valuation' })
      .refine((n) => (EXTERNAL_VALUATION_CHOICES as readonly number[]).includes(n), { error: 'Choose one of the listed marks' })
      .nullable(),
    onlineExamMax: z
      .number({ error: 'Enter the online exam marks as a number' })
      .int({ error: 'Online exam marks must be a whole number' })
      .min(0, { error: 'Online exam marks cannot be negative' })
      .max(1000, { error: 'Online exam marks cannot be more than 1000' }),
    valuationMode: z.number({ error: 'Enter the valuation as a number' }).int({ error: 'The valuation must be a whole number' }).min(0, { error: 'The valuation cannot be negative' }).max(99, { error: 'The valuation cannot be more than 99' }),
    ignoreInSemester: z.boolean(),
    lectureHours: decimal('Lecture hours', 100),
    tutorialHours: decimal('Tutorial hours', 100),
    practicalHours: decimal('Practical hours', 100),
    credits: decimal('Credits', 50),
    // Required: the subject's own fees are the only source of what its papers cost (no fallback to the programme's fees).
    examFee: requiredFee('Exam fee', 'exam fee'),
    arrearFee: requiredFee('Arrear fee', 'arrear fee'),
    reattempt: z.enum(['EVERY_SEMESTER', 'RESPECTIVE_ODD_EVEN']),
    outcomes: z
      .array(
        z.object({
          poMapping: z.string().trim().max(100, { error: 'The PO mapping can be up to 100 characters' }),
          btLevel: z.string().refine((v) => v === '' || (BT_LEVELS as readonly string[]).includes(v), { error: 'Choose a BT level from the list' }),
        }),
      )
      .max(20, { error: 'A subject can have up to 20 course outcomes' }),
    handlingStaff: z.array(
      z.object({
        staffId: z.number({ error: 'Choose the staff member in every handling staff row' }).int().positive(),
        section: z.string().trim().max(10, { error: 'The section can be up to 10 characters' }),
      }),
    ),
    boardId: z.number({ error: 'Choose a board' }).int().positive().nullable(),
    departmentId: z.number({ error: 'Choose a department' }).int().positive().nullable(),
  })
  .superRefine((s, ctx) => {
    const pairs = [
      ['internal', 'Internal', s.internalMin, s.internalMax],
      ['external', 'External', s.externalMin, s.externalMax],
      ['total', 'Total', s.totalMin, s.totalMax],
    ] as const;
    for (const [key, label, min, max] of pairs) {
      if (min !== null && max !== null && min > max) {
        ctx.addIssue({ code: 'custom', path: [`${key}Min`], message: `${label}: the minimum cannot be more than the maximum` });
      }
    }
    const seen = new Set<string>();
    s.handlingStaff.forEach((row, i) => {
      const key = `${row.staffId}:${row.section}`;
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['handlingStaff', i], message: 'The same staff member and section is listed twice' });
      seen.add(key);
    });
    if (s.internalMax !== null && s.externalMax !== null && s.totalMax !== null && s.internalMax + s.externalMax !== s.totalMax) {
      ctx.addIssue({ code: 'custom', path: ['totalMax'], message: 'Total maximum must equal the internal maximum plus the external maximum' });
    }
  });

export const subjectCreateSchema = subjectFieldsSchema.safeExtend({
  academicYear: z.number({ error: 'Choose the academic year' }).int().min(2000, { error: 'Enter a valid academic year' }).max(2100, { error: 'Enter a valid academic year' }),
  branchId: z.number({ error: 'Choose the branch' }).int().positive(),
});
export type SubjectCreateInput = z.infer<typeof subjectCreateSchema>;

/** The year and branch of a subject do not change by editing; moving subjects is done by migration. */
export const subjectUpdateSchema = subjectFieldsSchema;
export type SubjectUpdateInput = z.infer<typeof subjectUpdateSchema>;

/* ---------- screen payloads ---------- */

export interface SubjectRecord extends SubjectFields {
  id: number;
  academicYear: number;
  branchId: number;
  updatedAt: string;
}

/** A value in a pick-list such as boards or departments. */
export interface LookupOption {
  id: number;
  name: string;
}

export const lookupCreateSchema = z.object({
  name: z.string().trim().min(1, { error: 'Enter a name' }).max(120, { error: 'The name can be up to 120 characters' }),
});
export type LookupCreateInput = z.infer<typeof lookupCreateSchema>;

/** A branch to choose from, with where it sits (for example "Under Graduate › Engineering"). */
/** A member of staff to choose from. */
export interface StaffOption {
  id: number;
  loginId: string;
  name: string;
}

export interface BranchOption {
  id: number;
  name: string;
  path: string;
  /** The batches (Setup → Entity Setting) the branch belongs to, as Programmes & Branches lists them. */
  batches: number[];
}

/** Marks taken from the branch's level, offered when a new subject is started. */
export type SchemeDefaults = Pick<
  SubjectFields,
  'internalMax' | 'internalMin' | 'externalMax' | 'externalMin' | 'totalMax' | 'totalMin'
>;

/**
 * What this institution calls the marks columns. The database always stores them as internal / external / total;
 * the names come from the captions on the programme (for example "CIA", "CA" or "ESE").
 */
export interface MarkLabels {
  internal: string;
  external: string;
  total: string;
}

export const DEFAULT_MARK_LABELS: MarkLabels = { internal: 'Internal', external: 'External', total: 'Total' };

export interface SubjectsList {
  academicYear: number;
  branchId: number | null;
  subjects: SubjectRecord[];
  defaults: SchemeDefaults;
  markLabels: MarkLabels;
}

/** First view: the filter choices and the subjects for the starting filter, in one response. */
export interface SubjectsScreen extends SubjectsList {
  branches: BranchOption[];
  years: number[];
  /** Regulations to choose from (Setup → Entity Setting). */
  regulations: number[];
  boards: LookupOption[];
  departments: LookupOption[];
  staff: StaffOption[];
}
