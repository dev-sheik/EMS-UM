import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ApplicationInstitution } from './exam-applications.js';
import type { CycleOption } from './nominal-roll.js';
import { nextRefNo } from './qp-setting.js';
import type { BranchOption, LookupOption, SubjectCategory } from './subjects.js';

/** The mode of a subject as the appointment form shows it, from its category. */
export const subjectModeLabel = (category: SubjectCategory): string =>
  category === 'PRACTICAL' ? 'Practical' : category === 'THEORY_CUM_PRACTICAL' ? 'Theory / Practical' : 'Theory';

export const EXAMINER_MODES = [
  { value: 'THEORY', label: 'Theory' },
  { value: 'PRACTICAL', label: 'Practical' },
  { value: 'COMBINED', label: 'Theory and practical' },
] as const;
export type ExaminerMode = (typeof EXAMINER_MODES)[number]['value'];

const optionalDate = z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real date' })]);

/** The most valuation dates one appointment can have. */
export const EXAMINER_MAX_DATES = 5;
export const VALUATION_SESSIONS = [
  { value: 'FORENOON', label: 'FN' },
  { value: 'AFTERNOON', label: 'AN' },
] as const;
export type ValuationSession = (typeof VALUATION_SESSIONS)[number]['value'];
export interface ValuationDate {
  date: string;
  session: ValuationSession;
}

/** One examiner asked to value the answer scripts of one subject. */
export const examinerAppointmentSchema = z.object({
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  subjectId: z.number({ error: 'Choose the subject' }).int().positive(),
  mode: z.enum(['THEORY', 'PRACTICAL', 'COMBINED']),
  examinerId: z.number({ error: 'Choose the examiner' }).int().positive({ error: 'Choose the examiner' }),
  /** Left empty, the next number is made up when the appointment is saved. */
  refNo: z.string().trim().max(40, { error: 'The reference number can be up to 40 characters' }),
  letterDate: optionalDate,
  /** Up to five dates, each forenoon or afternoon. */
  dates: z
    .array(z.object({ date: z.string().refine(isRealIsoDate, { error: 'Choose a real valuation date' }), session: z.enum(['FORENOON', 'AFTERNOON']) }))
    .max(EXAMINER_MAX_DATES, { error: 'Up to five valuation dates' })
    .refine((list) => new Set(list.map((d) => `${d.date}|${d.session}`)).size === list.length, { error: 'The same date and session is entered twice' }),
  /** Left empty, the examiner gets every script of the subject. */
  scripts: z.number().int().min(1, { error: 'Scripts must be at least 1' }).max(100000).nullable(),
}).refine((v) => v.letterDate === '' || v.dates.every((d) => d.date >= v.letterDate), {
  // The letter's own day is allowed; only earlier dates are refused.
  error: 'A valuation date cannot be before the letter date',
  path: ['dates'],
});
export type ExaminerAppointmentInput = z.infer<typeof examinerAppointmentSchema>;

export interface ExaminerAppointment extends ExaminerAppointmentInput {
  id: number;
  /** The earliest valuation date, or empty. */
  valuationDate: string;
  examinerName: string;
  examinerDesignation: string;
  /** The examiner's phone number; empty for users who may not see contact details. */
  contact: string;
}

export interface ExaminerSubject {
  subjectId: number;
  code: string;
  name: string;
  semesterNo: number;
  branchId: number;
  branch: string;
  boardId: number | null;
  board: string;
  category: SubjectCategory;
  /** Students registered for the subject in the cycle. */
  registered: number;
  /** Answer scripts to be valued: for now every registered student's; later those who attended, without the absentees. */
  scripts: number;
}

export interface ExaminerOption {
  id: number;
  name: string;
  designation: string;
  /** The department of internal staff, or the board of external staff. */
  department: string;
  institution: string;
  category: 'INTERNAL' | 'EXTERNAL';
  qualification: string;
  yearsOfExperience: number | null;
  /** Empty for users who may not see contact details. */
  email: string;
  phone: string;
  valuationUg: boolean;
  valuationPg: boolean;
  practicalUg: boolean;
  practicalPg: boolean;
}

export interface ExaminerData {
  cycleId: number | null;
  subjects: ExaminerSubject[];
  appointments: ExaminerAppointment[];
  /** What every reference number starts with: the institution's short name and COE. */
  refBase: string;
  /** The examination in a reference number, for example 2026. */
  refTerm: string;
  /** Reference numbers already used in the cycle. */
  refs: string[];
  contactHidden: boolean;
}

export interface ExaminerScreen extends ExaminerData {
  cycles: CycleOption[];
  branches: BranchOption[];
  boards: LookupOption[];
  /** Every department and board name, for filtering examiners. */
  departments: string[];
  examiners: ExaminerOption[];
}

/** Everything the examiner appointment letter prints. */
export interface ExaminerLetter {
  institution: ApplicationInstitution;
  refNo: string;
  letterDate: string;
  valuationDates: ValuationDate[];
  examiner: { name: string; designation: string; institution: string; department: string; address: string; phone: string; email: string };
  examName: string;
  /** End Semester or Supplementary. */
  termName: string;
  /** The month and year the examinations are held, for example NOVEMBER/DECEMBER 2026. */
  examMonths: string;
  institutionPhone: string;
  institutionEmail: string;
  coeName: string;
  /** What time each session runs, for the order. */
  sessionTimes: { forenoon: string; afternoon: string };
  branch: string;
  regulation: string;
  subjectCode: string;
  subjectName: string;
  mode: ExaminerMode;
  scripts: number;
  remuneration: string;
}

const MODE_CODE: Record<ExaminerMode, string> = { THEORY: 'THRY', PRACTICAL: 'PRAC', COMBINED: 'THPR' };

/** A board's short form for a reference number: a short name stays as it is, several words give their initials, a long word its first two consonants. */
export function boardCode(board: string): string {
  const name = board.trim().toUpperCase();
  const words = name.split(/[^A-Z0-9]+/).filter(Boolean);
  if (words.length === 0) return 'GEN';
  if (words.length > 1) return words.map((w) => w[0]).join('');
  const word = words[0] as string;
  if (word.length <= 4) return word;
  const consonants = word.replace(/[AEIOU]/g, '');
  return (consonants.slice(0, 2) || word.slice(0, 2)).padEnd(2, word[1] ?? 'X');
}

/** The examination as a reference number writes it: the year, with SUPPL/ in front for a supplementary cycle. */
export function refTermOf(cycle: { year: number; term: 'END_SEMESTER' | 'SUPPLEMENTARY' }): string {
  return `${cycle.term === 'SUPPLEMENTARY' ? 'SUPPL/' : ''}${cycle.year}`;
}

/** A reference number such as SRIET/COE/CV/THRY/2026/003: institution, COE, board, mode, year and a running number. */
export function examinerRefNo(base: string, board: string, mode: ExaminerMode, term: string, existing: string[]): string {
  return nextRefNo(`${base}/${boardCode(board)}/${MODE_CODE[mode]}/${term}`, existing);
}
