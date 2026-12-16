import { z } from 'zod';

export type ProgrammeKind = 'LEVEL' | 'CATEGORY' | 'BRANCH';

/** What a node can contain: levels hold categories, categories hold branches. */
export const CHILD_KIND: Record<ProgrammeKind, ProgrammeKind | null> = {
  LEVEL: 'CATEGORY',
  CATEGORY: 'BRANCH',
  BRANCH: null,
};

export const KIND_LABEL: Record<ProgrammeKind, string> = {
  LEVEL: 'Level',
  CATEGORY: 'Category',
  BRANCH: 'Branch',
};

/* ---------- default exam fee structure ---------- */

export const FEE_FIELDS = [
  { key: 'applicationFee', label: 'Application fee' },
  { key: 'theoryFee', label: 'Theory fee' },
  { key: 'practicalRegularFee', label: 'Practical fee (regular hours)' },
  { key: 'practicalSpecialFee', label: 'Practical fee (special hours)' },
  { key: 'theoryCumPracticalFee', label: 'Theory cum practical fee' },
  { key: 'projectVivaFee', label: 'Project / viva voce fee' },
  { key: 'internshipFee', label: 'Internship / inplant / soft skill fee' },
  { key: 'arrearPerPaperFee', label: 'Additional fee to arrears per paper' },
  { key: 'semesterMarksheetFee', label: 'Semester marksheet fee' },
  { key: 'consolidatedMarksheetFee', label: 'Consolidated marksheet fee' },
  { key: 'improvementFee', label: 'Improvement fee' },
  { key: 'lateFee', label: 'Late fee' },
  { key: 'collegeCertificatesFee', label: 'College certificates fee' },
  { key: 'universityCertificatesFee', label: 'University certificates fee' },
  { key: 'miscellaneousFee', label: 'Miscellaneous fee' },
  { key: 'otherFee', label: 'Other fee' },
] as const;
export type FeeKey = (typeof FEE_FIELDS)[number]['key'];
export type Fees = Record<FeeKey, number | null>;

/* ---------- default valuation scheme ---------- */

export interface SchemeComponent {
  max: number | null;
  min: number | null;
  caption: string;
  description: string;
}
export interface ValuationScheme {
  internal: SchemeComponent;
  external: SchemeComponent;
  total: SchemeComponent;
}
export const SCHEME_ROWS = [
  { key: 'internal', label: 'Internal' },
  { key: 'external', label: 'External' },
  { key: 'total', label: 'Total' },
] as const;

/* ---------- default examination term captions ---------- */

export const TERM_ROWS = [
  { key: 'oddRegular', label: 'Odd semester (regular)' },
  { key: 'oddSupplementary', label: 'Odd semester (supplementary)' },
  { key: 'evenRegular', label: 'Even semester (regular)' },
  { key: 'evenSupplementary', label: 'Even semester (supplementary)' },
] as const;
export type TermKey = (typeof TERM_ROWS)[number]['key'];

export interface TermCaptions {
  /** Shown on all reports; "yearPlus" adds the year to the caption. */
  allReports: Record<TermKey, { caption: string; yearPlus: boolean }>;
  semesterSheets: Record<TermKey, string>;
  consolidatedSheets: Record<TermKey, string>;
}

export interface LevelConfig {
  years: number | null;
  semesters: number | null;
  /** Not asked for in the form; kept for values supplied by an upload. Null when not given. */
  needPartNumber: boolean | null;
  fees: Fees;
  valuation: ValuationScheme;
  termCaptions: TermCaptions;
}

const eachTerm = <T>(make: () => T): Record<TermKey, T> => ({
  oddRegular: make(),
  oddSupplementary: make(),
  evenRegular: make(),
  evenSupplementary: make(),
});

/** Empty configuration: amounts, marks and captions are entered by the college. */
export function emptyLevelConfig(): LevelConfig {
  const component = (): SchemeComponent => ({ max: null, min: null, caption: '', description: '' });
  return {
    years: null,
    semesters: null,
    needPartNumber: null,
    fees: Object.fromEntries(FEE_FIELDS.map((f) => [f.key, null])) as Fees,
    valuation: { internal: component(), external: component(), total: component() },
    termCaptions: {
      allReports: eachTerm(() => ({ caption: '', yearPlus: false })),
      semesterSheets: eachTerm(() => ''),
      consolidatedSheets: eachTerm(() => ''),
    },
  };
}

/* ---------- validation ---------- */

const amount = z
  .number({ error: 'Enter an amount' })
  .min(0, { error: 'Amounts cannot be negative' })
  .max(100_000_000, { error: 'That amount is too large' })
  .nullable();
const marks = z
  .number({ error: 'Enter marks as a number' })
  .int({ error: 'Marks must be whole numbers' })
  .min(0, { error: 'Marks cannot be negative' })
  .max(1000, { error: 'Marks cannot be more than 1000' })
  .nullable();
const caption = z.string().trim().max(60, { error: 'Captions can be up to 60 characters' });

const componentSchema = z.object({
  max: marks,
  min: marks,
  caption,
  description: z.string().trim().max(120, { error: 'Descriptions can be up to 120 characters' }),
});

const termMap = <T extends z.ZodType>(item: T) =>
  z.object({
    oddRegular: item,
    oddSupplementary: item,
    evenRegular: item,
    evenSupplementary: item,
  });

export const levelConfigSchema = z
  .object({
    years: z.number({ error: 'Enter the number of years' }).int().min(1, { error: 'Years must be at least 1' }).max(10, { error: 'Years cannot be more than 10' }).nullable(),
    semesters: z.number({ error: 'Enter the number of semesters' }).int().min(1, { error: 'Semesters must be at least 1' }).max(20, { error: 'Semesters cannot be more than 20' }).nullable(),
    needPartNumber: z.boolean().nullable().default(null),
    fees: z.object(Object.fromEntries(FEE_FIELDS.map((f) => [f.key, amount])) as Record<FeeKey, typeof amount>),
    valuation: z.object({ internal: componentSchema, external: componentSchema, total: componentSchema }),
    termCaptions: z.object({
      allReports: termMap(z.object({ caption, yearPlus: z.boolean() })),
      semesterSheets: termMap(caption),
      consolidatedSheets: termMap(caption),
    }),
  })
  .superRefine((config, ctx) => {
    for (const row of SCHEME_ROWS) {
      const c = config.valuation[row.key];
      if (c.max !== null && c.min !== null && c.min > c.max) {
        ctx.addIssue({ code: 'custom', path: ['valuation', row.key, 'min'], message: `${row.label}: the minimum cannot be more than the maximum` });
      }
    }
    const { internal, external, total } = config.valuation;
    if (internal.max !== null && external.max !== null && total.max !== null && internal.max + external.max !== total.max) {
      ctx.addIssue({ code: 'custom', path: ['valuation', 'total', 'max'], message: 'Total maximum must equal the internal maximum plus the external maximum' });
    }
  });

const baseSchema = z.object({
  code: z.string().trim().min(1, { error: 'Enter a code' }).max(20, { error: 'The code can be up to 20 characters' }),
  name: z.string().trim().min(1, { error: 'Enter the full name' }).max(200, { error: 'The name can be up to 200 characters' }),
  shortName: z.string().trim().max(40, { error: 'The short name can be up to 40 characters' }),
  academicYear: z.number({ error: 'Enter the academic year' }).int({ error: 'Enter a year such as 2025' }).min(2000, { error: 'Enter a year such as 2025' }).max(2100, { error: 'Enter a year such as 2025' }),
  /** Every level, category and branch has its own configuration (fees differ by category and branch). */
  config: levelConfigSchema.nullable(),
  /** The regulation (an earlier year's details) a batch follows. Blank, or the batch's own year, starts a regulation of its own. */
  regulationYear: z.number().int().min(2000).max(2100).optional(),
});

export const programmeCreateSchema = baseSchema.extend({ parentId: z.number().int().positive().nullable() });
export type ProgrammeCreateInput = z.infer<typeof programmeCreateSchema>;

/** `academicYear` is the year the details are saved under; `fromYear` is the year they were opened under, so that a different value moves them. */
export const programmeUpdateSchema = baseSchema.extend({
  fromYear: z.number().int().min(2000).max(2100).optional(),
});
export type ProgrammeUpdateInput = z.infer<typeof programmeUpdateSchema>;

/* ---------- screen payloads ---------- */

export interface ProgrammeNode {
  id: number;
  parentId: number | null;
  kind: ProgrammeKind;
  code: string;
  name: string;
  shortName: string;
  /** The academic years this record has its own details for, oldest first. Empty never happens: a record always has one. */
  versionYears: number[];
  /** The regulation each of those years follows, by year ("2026": 2024); the year itself when its details are its own. */
  regulationByYear: Record<string, number>;
}

export interface ProgrammeDetail extends ProgrammeNode {
  /** Ancestors from the top, not including this node. */
  path: { id: number; name: string }[];
  childCount: number;
  /** The academic year being viewed. */
  year: number;
  /**
   * The year whose details apply to the viewed year: the newest version not later than it. Null when the record
   * only starts after the viewed year (the details are then empty).
   */
  versionYear: number | null;
  /** The regulation that year follows: the year its details started from (the year itself when they are its own). */
  regulationYear: number | null;
  config: LevelConfig;
  updatedAt: string;
}

/** Everything the screen needs for its first view, in one response. */
export interface ProgrammesScreen {
  nodes: ProgrammeNode[];
  /** The batches (Setup → Entity Setting), newest first. */
  years: number[];
  /** The regulations to choose from, newest first. */
  regulations: number[];
  /** The academic year the screen opens on (the newest one). */
  year: number;
  selected: ProgrammeDetail | null;
}

/** Enough of a programme record to tell which batches it belongs to. */
export interface ProgrammeYears {
  id: number;
  parentId: number | null;
  /** The academic years the record has its own details for. */
  versionYears: readonly number[];
}

/**
 * Whether a level, category or branch belongs to a batch, as Programmes & Branches lists it. A level belongs to the batches
 * it has its own details for. A category or branch belongs when its parent does and its details for that batch are not
 * older than its parent's: one removed from a batch (or not yet brought down into a new regulation) is left out.
 */
export function programmeInBatch(nodes: readonly ProgrammeYears[], node: ProgrammeYears, year: number): boolean {
  const detailsYear = (n: ProgrammeYears): number | null => n.versionYears.reduce<number | null>((best, y) => (y <= year && (best === null || y > best) ? y : best), null);
  const check = (n: ProgrammeYears, depth: number): boolean => {
    if (n.versionYears.length === 0) return true;
    const mine = detailsYear(n);
    if (mine === null) return false;
    const parent = n.parentId === null ? undefined : nodes.find((x) => x.id === n.parentId);
    if (!parent || depth > 10) return n.versionYears.includes(year);
    const theirs = detailsYear(parent);
    return check(parent, depth + 1) && (theirs === null || mine >= theirs);
  };
  return check(node, 0);
}

/** The version that applies to a year: the newest one not later than it. */
export function versionFor<T extends { academicYear: number }>(versions: T[], year: number): T | null {
  let best: T | null = null;
  for (const v of versions) if (v.academicYear <= year && (best === null || v.academicYear > best.academicYear)) best = v;
  return best;
}
