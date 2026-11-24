import { paperFee, type ApplicationFees } from './exam-applications.js';
import type { CycleOption, RegistrationKind, RollStudent, RollSubject } from './nominal-roll.js';

/** The heading of the printed and exported roll, for example "Nominal roll for the end semester examinations - November/December 2026". */
export const rollTitle = (cycle: Pick<CycleOption, 'year' | 'semester' | 'term'>): string =>
  `NOMINAL ROLL FOR THE ${cycle.term === 'END_SEMESTER' ? 'END SEMESTER' : 'SUPPLEMENTARY'} EXAMINATIONS - ${cycle.semester === 'ODD' ? 'NOVEMBER/DECEMBER' : 'APRIL/MAY'} ${cycle.year}`;

/** One line of a student's registrations on the roll: the papers of one semester and what they cost. */
export interface RollFeeLine {
  semesterNo: number;
  papers: { subjectId: number; code: string; kind: RegistrationKind; additional: boolean }[];
  amount: number;
}

export interface RollStudentFees {
  /** One line per semester, oldest semester first. */
  lines: RollFeeLine[];
  papers: number;
  /** The application fee, charged once to a student with any paper. */
  applicationFee: number;
  /** Everything the student pays: zero for a student exempt from fees. */
  total: number;
  /** Fees of the programme that were needed but are not set up (they count as zero). */
  missing: (keyof ApplicationFees)[];
}

/**
 * An improvement / additional course: an optional subject the student chose on top of the semester's own subjects
 * (registered as an improvement, or as a regular paper of an optional subject).
 */
export const isAdditional = (kind: RegistrationKind, subject: Pick<RollSubject, 'subjectType'> | undefined): boolean =>
  kind === 'IMPROVEMENT' || (kind === 'REGULAR' && subject?.subjectType === 'OPTIONAL');

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * What a student on the nominal roll registers for and pays, grouped by semester as the printed roll shows it.
 * Each paper costs what `paperFee` says: the subject's own fee, else the programme's fee for its kind and category.
 */
export function rollStudentFees(
  student: Pick<RollStudent, 'subjects' | 'candidateIds' | 'feeExempt'>,
  subjectById: ReadonlyMap<number, RollSubject>,
  fees: ApplicationFees | undefined,
): RollStudentFees {
  const missing = new Set<keyof ApplicationFees>();
  const bySemester = new Map<number, RollFeeLine>();
  const order = (id: number) => {
    const at = student.candidateIds.indexOf(id);
    return at === -1 ? student.candidateIds.length : at;
  };
  const entries = [...student.subjects].sort(
    (a, b) => order(a.subjectId) - order(b.subjectId) || (subjectById.get(a.subjectId)?.code ?? '').localeCompare(subjectById.get(b.subjectId)?.code ?? ''),
  );
  for (const e of entries) {
    const subject = subjectById.get(e.subjectId);
    const semesterNo = subject?.semesterNo ?? 0;
    const line = bySemester.get(semesterNo) ?? { semesterNo, papers: [], amount: 0 };
    let amount = 0;
    if (fees && subject) {
      const fee = paperFee({ kind: e.kind, category: subject.category ?? 'THEORY', examFee: subject.examFee, arrearFee: subject.arrearFee }, fees);
      amount = fee.amount;
      for (const m of fee.missing) missing.add(m);
    }
    line.papers.push({ subjectId: e.subjectId, code: subject?.code ?? String(e.subjectId), kind: e.kind, additional: isAdditional(e.kind, subject) });
    line.amount = round(line.amount + amount);
    bySemester.set(semesterNo, line);
  }
  const lines = [...bySemester.values()].sort((a, b) => a.semesterNo - b.semesterNo);
  const papers = student.subjects.length;
  let applicationFee = 0;
  if (papers > 0 && fees) {
    if (fees.applicationFee === null) missing.add('applicationFee');
    applicationFee = fees.applicationFee ?? 0;
  }
  const exempt = (student.feeExempt ?? '') !== '';
  return {
    lines,
    papers,
    applicationFee,
    total: exempt ? 0 : round(lines.reduce((n, l) => n + l.amount, 0) + applicationFee),
    missing: [...missing],
  };
}
