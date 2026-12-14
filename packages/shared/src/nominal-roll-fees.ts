import { applicationFeeFor, ARREAR_ONLY_QUOTA, paperFee, type ApplicationFees } from './exam-applications.js';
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
  /** Everything the student pays (a student of the 7.5 quota pays only the additional arrear fee of each arrear paper). */
  total: number;
  /** Fees of the programme that were needed but are not set up (they count as zero). */
  missing: (keyof ApplicationFees)[];
  /** Codes of subjects whose exam or arrear fee is needed but not set under Setup → Subjects (they count as zero). */
  noSubjectFee: string[];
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
 * Each paper costs what `paperFee` says (the same rule the examination application forms use): the subject's exam fee, or its
 * arrear fee for an arrear paper, with no fallback to the programme's fees; NPTEL/SWAYAM papers and the 7.5 quota follow the COE exemptions in `paperFee` and `applicationFeeFor`.
 * `feeExempt` is set by the server only for the 7.5 quota.
 */
export function rollStudentFees(
  student: Pick<RollStudent, 'subjects' | 'candidateIds' | 'feeExempt'>,
  subjectById: ReadonlyMap<number, RollSubject>,
  fees: ApplicationFees | undefined,
): RollStudentFees {
  const missing = new Set<keyof ApplicationFees>();
  const noSubjectFee = new Set<string>();
  const bySemester = new Map<number, RollFeeLine>();
  const order = (id: number) => {
    const at = student.candidateIds.indexOf(id);
    return at === -1 ? student.candidateIds.length : at;
  };
  const quota = (student.feeExempt ?? '') !== '' ? ARREAR_ONLY_QUOTA : null;
  const entries = [...student.subjects].sort(
    (a, b) => order(a.subjectId) - order(b.subjectId) || (subjectById.get(a.subjectId)?.code ?? '').localeCompare(subjectById.get(b.subjectId)?.code ?? ''),
  );
  for (const e of entries) {
    const subject = subjectById.get(e.subjectId);
    const semesterNo = subject?.semesterNo ?? 0;
    const line = bySemester.get(semesterNo) ?? { semesterNo, papers: [], amount: 0 };
    let amount = 0;
    if (fees && subject) {
      const fee = paperFee({ kind: e.kind, category: subject.category ?? 'THEORY', quota, examFee: subject.examFee, arrearFee: subject.arrearFee }, fees);
      amount = fee.amount;
      for (const m of fee.missing) missing.add(m);
      if (fee.noSubjectFee) noSubjectFee.add(subject.code);
    }
    line.papers.push({ subjectId: e.subjectId, code: subject?.code ?? String(e.subjectId), kind: e.kind, additional: isAdditional(e.kind, subject) });
    line.amount = round(line.amount + amount);
    bySemester.set(semesterNo, line);
  }
  const lines = [...bySemester.values()].sort((a, b) => a.semesterNo - b.semesterNo);
  const papers = student.subjects.length;
  let applicationFee = 0;
  if (papers > 0 && fees) {
    const application = applicationFeeFor(entries.map((e) => ({ category: subjectById.get(e.subjectId)?.category ?? 'THEORY' })), quota, fees);
    for (const m of application.missing) missing.add(m);
    applicationFee = application.amount;
  }
  return {
    lines,
    papers,
    applicationFee,
    total: round(lines.reduce((n, l) => n + l.amount, 0) + applicationFee),
    missing: [...missing],
    noSubjectFee: [...noSubjectFee],
  };
}
