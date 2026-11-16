import { z } from 'zod';
import { isRealIsoDate } from './holidays.js';
import type { ApplicationInstitution } from './exam-applications.js';
import type { ExamSession } from './exam-schedule.js';
import type { CycleOption } from './nominal-roll.js';
import type { RateUnit } from './settings.js';

const base = {
  cycleId: z.number({ error: 'Choose the exam cycle' }).int().positive(),
  rateId: z.number({ error: 'Choose the duty' }).int().positive({ error: 'Choose the duty' }),
  staffId: z.number({ error: 'Choose the staff member' }).int().positive({ error: 'Choose the staff member' }),
  session: z.enum(['FORENOON', 'AFTERNOON'], { error: 'Choose the session' }),
  hallId: z.number().int().positive().nullable(),
  subjectId: z.number().int().positive().nullable(),
  quantity: z.number().int().min(1, { error: 'The quantity must be at least 1' }).max(100000).nullable(),
};

/** One person on one duty at one date and session. */
export const dutyAllotmentSchema = z.object({
  ...base,
  examDate: z.string().refine(isRealIsoDate, { error: 'Choose the date of the duty' }),
});
export type DutyAllotmentInput = z.infer<typeof dutyAllotmentSchema>;

/** The same duty for every working day from one date to another. */
export const dutyBulkSchema = z
  .object({
    ...base,
    fromDate: z.string().refine(isRealIsoDate, { error: 'Choose the first date' }),
    toDate: z.string().refine(isRealIsoDate, { error: 'Choose the last date' }),
  })
  .superRefine((v, ctx) => {
    if (v.fromDate > v.toDate) ctx.addIssue({ code: 'custom', path: ['toDate'], message: 'The last date cannot come before the first' });
  });
export type DutyBulkInput = z.infer<typeof dutyBulkSchema>;

export interface DutyAllotment extends DutyAllotmentInput {
  id: number;
  dutyLabel: string;
  staffName: string;
  staffCategory: string;
  institution: string;
  hallName: string;
  subjectCode: string;
}

/** A duty with the rates its claim is worked out from. */
export interface DutyRate {
  id: number;
  dutyKey: string;
  label: string;
  unit: RateUnit;
  claimHalfDay: number | null;
  claimFullDay: number | null;
  claimPerUnit: number | null;
  daHalfDay: number | null;
  daFullDay: number | null;
}

export interface DutyStaffPick {
  id: number;
  name: string;
  designation: string;
  category: string;
  institution: string;
}

/** A hall as it stands for a duty date and session: students seated in it by the seating plans, and duties already given for it. */
export interface DutyHallHint {
  hallId: number;
  name: string;
  seated: number;
  duties: number;
}

export interface DutyData {
  cycleId: number | null;
  allotments: DutyAllotment[];
}

export interface DutyScreen extends DutyData {
  cycles: CycleOption[];
  rates: DutyRate[];
  staff: DutyStaffPick[];
  halls: { id: number; name: string }[];
  subjects: { id: number; code: string; name: string }[];
}

export interface DutySetup {
  institution: ApplicationInstitution;
  examName: string;
}

/* ---------- claims and abstract ---------- */

export interface ClaimLine {
  date: string;
  /** Both sessions of the day when the person had both on this duty. */
  sessions: ExamSession[];
  duty: string;
  hall: string;
  subjectCode: string;
  quantity: number | null;
  claim: number;
  allowance: number;
}

export interface StaffClaim {
  staffId: number;
  name: string;
  institution: string;
  lines: ClaimLine[];
  claimTotal: number;
  allowanceTotal: number;
  total: number;
}

export interface ClaimResult {
  claims: StaffClaim[];
  /** Duties that were worked but have no rate set up: they count as zero. */
  missingRates: string[];
  grandTotal: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What each person can claim. Per-day duties: the half-day rate for one session of a date, the full-day rate when the same
 * duty was done in both sessions (twice the half-day rate when no full-day rate is set). Per-unit duties: quantity times
 * the per-unit rate. The allowance follows the same half-day / full-day rule. A duty without a rate counts as zero.
 */
export function computeClaims(allotments: DutyAllotment[], rates: DutyRate[]): ClaimResult {
  const rateOf = new Map(rates.map((r) => [r.id, r]));
  const missing = new Set<string>();
  const byStaff = new Map<number, StaffClaim>();

  // One line per person, duty and date.
  const groups = new Map<string, DutyAllotment[]>();
  for (const a of allotments) {
    const key = `${a.staffId}|${a.rateId}|${a.examDate}`;
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  for (const items of groups.values()) {
    const first = items[0] as DutyAllotment;
    const rate = rateOf.get(first.rateId);
    if (!rate) continue;
    const both = new Set(items.map((i) => i.session)).size === 2;
    const quantity = items.reduce((n, i) => n + (i.quantity ?? 0), 0);
    const day = (half: number | null, full: number | null) => (both ? (full ?? (half === null ? null : half * 2)) : half);
    const perUnit = rate.unit !== 'DAY' && rate.unit !== 'FIXED';

    let claim = 0;
    if (perUnit) {
      if (rate.claimPerUnit === null) missing.add(rate.label);
      claim = (rate.claimPerUnit ?? 0) * quantity;
    } else {
      const amount = day(rate.claimHalfDay, rate.claimFullDay);
      if (amount === null) missing.add(rate.label);
      claim = amount ?? 0;
    }
    const allowance = day(rate.daHalfDay, rate.daFullDay) ?? 0;

    const person =
      byStaff.get(first.staffId) ??
      ({ staffId: first.staffId, name: first.staffName, institution: first.institution, lines: [], claimTotal: 0, allowanceTotal: 0, total: 0 } as StaffClaim);
    person.lines.push({
      date: first.examDate,
      sessions: items.map((i) => i.session).sort(),
      duty: rate.label,
      hall: [...new Set(items.map((i) => i.hallName).filter(Boolean))].join(', '),
      subjectCode: [...new Set(items.map((i) => i.subjectCode).filter(Boolean))].join(', '),
      quantity: perUnit ? quantity : null,
      claim: round2(claim),
      allowance: round2(allowance),
    });
    byStaff.set(first.staffId, person);
  }

  const claims = [...byStaff.values()]
    .map((p) => {
      p.lines.sort((a, b) => a.date.localeCompare(b.date) || a.duty.localeCompare(b.duty));
      const claimTotal = round2(p.lines.reduce((n, l) => n + l.claim, 0));
      const allowanceTotal = round2(p.lines.reduce((n, l) => n + l.allowance, 0));
      return { ...p, claimTotal, allowanceTotal, total: round2(claimTotal + allowanceTotal) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { claims, missingRates: [...missing].sort(), grandTotal: round2(claims.reduce((n, c) => n + c.total, 0)) };
}

export interface AbstractRow {
  date: string;
  session: ExamSession;
  /** People on duty in this session, by duty label. */
  counts: Record<string, number>;
  total: number;
}

/** How many people are on each duty in each session, and in all. */
export function dutyAbstract(allotments: DutyAllotment[]): { rows: AbstractRow[]; duties: string[]; totals: Record<string, number>; total: number } {
  const duties = [...new Set(allotments.map((a) => a.dutyLabel))].sort();
  const byKey = new Map<string, AbstractRow>();
  const totals: Record<string, number> = {};
  for (const a of allotments) {
    const key = `${a.examDate}|${a.session}`;
    const row = byKey.get(key) ?? { date: a.examDate, session: a.session, counts: {}, total: 0 };
    row.counts[a.dutyLabel] = (row.counts[a.dutyLabel] ?? 0) + 1;
    row.total += 1;
    totals[a.dutyLabel] = (totals[a.dutyLabel] ?? 0) + 1;
    byKey.set(key, row);
  }
  const rows = [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.session.localeCompare(b.session));
  return { rows, duties, totals, total: allotments.length };
}
