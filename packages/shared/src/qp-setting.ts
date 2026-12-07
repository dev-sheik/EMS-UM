import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ApplicationInstitution } from './exam-applications.js';
import type { CycleOption } from './nominal-roll.js';
import type { BranchOption } from './subjects.js';

export const QP_USAGES = [
  { value: 'USED', label: 'Used' },
  { value: 'NOT_USED', label: 'Not used' },
] as const;
export type QpUsage = (typeof QP_USAGES)[number]['value'];

const optionalDate = z.union([z.literal(''), z.string().refine(isRealIsoDate, { error: 'Choose a real date' })]);

/** One setter asked to set one set of a question paper (a request letter) and what came back. */
export const qpOfferSchema = z
  .object({
    cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
    qpCode: z.string().trim().min(1, { error: 'Choose the question paper' }).max(30),
    subjectId: z.number({ error: 'Choose the question paper' }).int().positive(),
    setName: z.string().trim().min(1, { error: 'Enter the set, for example A' }).max(10, { error: 'The set can be up to 10 characters' }),
    setterId: z.number({ error: 'Choose the question paper setter' }).int().positive({ error: 'Choose the question paper setter' }),
    /** Left empty, the next number is made up when the offer is saved. */
    refNo: z.string().trim().max(40, { error: 'The reference number can be up to 40 characters' }),
    letterDate: z.string().refine(isRealIsoDate, { error: 'Choose the date of the request' }),
    expectedDate: optionalDate,
    maxMarks: z.number().int().min(1, { error: 'Maximum marks must be at least 1' }).max(1000).nullable(),
    setCount: z.number({ error: 'Enter the number of sets' }).int().min(1, { error: 'At least one set' }).max(20),
    schemeCount: z.number({ error: 'Enter the number of schemes' }).int().min(0).max(20),
    translation: z.boolean(),
    receivedDate: optionalDate,
    usage: z.enum(['USED', 'NOT_USED']).nullable(),
    remarks: z.string().trim().max(300, { error: 'Remarks can be up to 300 characters' }),
    reusedFromId: z.number().int().positive().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.expectedDate !== '' && v.expectedDate < v.letterDate) {
      ctx.addIssue({ code: 'custom', path: ['expectedDate'], message: 'The expected date cannot be before the request date' });
    }
    if (v.receivedDate !== '' && v.receivedDate < v.letterDate) {
      ctx.addIssue({ code: 'custom', path: ['receivedDate'], message: 'The paper cannot be received before it was requested' });
    }
    if (v.usage !== null && v.receivedDate === '') {
      ctx.addIssue({ code: 'custom', path: ['usage'], message: 'A paper can be marked used or not used only after it is received' });
    }
  });
export type QpOfferInput = z.infer<typeof qpOfferSchema>;

export interface QpOffer extends QpOfferInput {
  id: number;
  setterName: string;
  setterDesignation: string;
  /** The paper this one reuses, as "Cycle name – set" for display. */
  reusedFromLabel: string;
}

/** A question paper of the cycle's timetable: subjects sharing a code are one paper. */
export interface QpPaper {
  qpCode: string;
  /** The subject that stands for the paper (the first of those sharing its code). */
  subjectId: number;
  code: string;
  name: string;
  semesterNo: number;
  branchId: number;
  branch: string;
  /** The board (or, without one, the department) that owns the paper's subject, offered as the starting choice when picking a setter; blank when it has none. */
  department: string;
  /** Every branch that sits this paper, so the branch filter finds it under each of them. */
  branchIds: number[];
  /** Other subjects that share this paper's code. */
  alsoFor: string[];
  /** yyyy-mm-dd, or empty */
  examDate: string;
}

export interface QpSetterOption {
  id: number;
  name: string;
  designation: string;
  /** The department of internal staff, or the board of external staff. */
  department: string;
  institution: string;
  /** Internal staff of the college, or external staff from another institution. */
  category: 'INTERNAL' | 'EXTERNAL';
  /** The subjects they handle, for example "Web Technology -1, Software Engineering -2" (the number is their sections). */
  handling: string;
  qualification: string;
  yearsOfExperience: number | null;
  /** The address mail goes to: the college address, else the residential one. */
  email: string;
  phone: string;
  qpSettingUg: boolean;
  qpSettingPg: boolean;
}

export interface QpSettingData {
  cycleId: number | null;
  papers: QpPaper[];
  offers: QpOffer[];
  /** The reference number a new request would get. */
  nextRefNo: string;
}

export interface QpSettingScreen extends QpSettingData {
  cycles: CycleOption[];
  branches: BranchOption[];
  setters: QpSetterOption[];
  /** Every department and board name, for filtering setters. */
  departments: string[];
}

/** An earlier request, for the history of a subject or of a setter. */
export interface QpHistoryRow {
  id: number;
  cycleName: string;
  qpCode: string;
  subjectCode: string;
  subjectName: string;
  setName: string;
  setterName: string;
  refNo: string;
  letterDate: string;
  receivedDate: string;
  usage: QpUsage | null;
}

export interface QpHistory {
  subject: QpHistoryRow[];
  setter: QpHistoryRow[];
}

/** Everything the appointment order prints. */
export interface QpOrder {
  institution: ApplicationInstitution;
  refNo: string;
  letterDate: string;
  expectedDate: string;
  setter: { name: string; designation: string; institution: string; department: string };
  examName: string;
  branch: string;
  regulation: string;
  subjectCode: string;
  subjectName: string;
  durationHours: number;
  maxMarks: number | null;
  setCount: number;
  schemeCount: number;
  translation: boolean;
  instructions: string;
  remuneration: string;
}

/**
 * A reference number for a request letter: institution short name, COE, year and a random number, for example
 * SRIET/COE/2026/417. The random part is drawn again until it is not used in the cycle already.
 */
export function newRefNo(short: string, year: number, existing: string[], random: () => number = Math.random): string {
  const prefix = `${short || 'INST'}/COE/${year}`;
  const used = new Set(existing);
  for (let i = 0; i < 200; i++) {
    const ref = `${prefix}/${String(1 + Math.floor(random() * 999)).padStart(3, '0')}`;
    if (!used.has(ref)) return ref;
  }
  // The cycle is nearly full of random numbers: carry on from the largest one.
  const largest = existing.reduce((m, r) => (r.startsWith(`${prefix}/`) ? Math.max(m, Number(r.slice(prefix.length + 1)) || 0) : m), 0);
  return `${prefix}/${String(largest + 1).padStart(3, '0')}`;
}

/** A running number for a prefix: the largest serial already used, plus one. Other letters in the app use it. */
export function nextRefNo(prefix: string, existing: string[]): string {
  let max = 0;
  for (const ref of existing) {
    if (!ref.startsWith(`${prefix}/`)) continue;
    const n = Number(ref.slice(prefix.length + 1));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefix}/${String(max + 1).padStart(3, '0')}`;
}
