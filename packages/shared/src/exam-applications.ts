import type { CycleOption, RegistrationKind } from './nominal-roll.js';
import type { BranchOption, SubjectCategory } from './subjects.js';

export type ApplicationKindFilter = 'REGULAR' | 'ARREAR' | 'BOTH';

/** The fees of a programme level (Setup → Programmes & Branches) that an examination application uses. Empty ones are null. */
export interface ApplicationFees {
  applicationFee: number | null;
  theoryFee: number | null;
  practicalRegularFee: number | null;
  theoryCumPracticalFee: number | null;
  projectVivaFee: number | null;
  internshipFee: number | null;
  arrearPerPaperFee: number | null;
  improvementFee: number | null;
  semesterMarksheetFee: number | null;
  consolidatedMarksheetFee: number | null;
  universityCertificatesFee: number | null;
  collegeCertificatesFee: number | null;
  lateFee: number | null;
  otherFee: number | null;
}

export const FEE_NAME: Record<keyof ApplicationFees, string> = {
  applicationFee: 'Application fee',
  theoryFee: 'Theory fee',
  practicalRegularFee: 'Practical fee',
  theoryCumPracticalFee: 'Theory cum practical fee',
  projectVivaFee: 'Project / viva voce fee',
  internshipFee: 'Internship / soft skill fee',
  arrearPerPaperFee: 'Additional fee to arrears per paper',
  improvementFee: 'Improvement fee',
  semesterMarksheetFee: 'Semester marksheet fee',
  consolidatedMarksheetFee: 'Consolidated marksheet fee',
  universityCertificatesFee: 'University certificates fee',
  collegeCertificatesFee: 'College certificates fee',
  lateFee: 'Late fee',
  otherFee: 'Other fee',
};

export interface PaperFeeInput {
  kind: RegistrationKind;
  category: SubjectCategory;
  /** The subject's own exam fee (Setup → Subjects); blank or zero means it has none. */
  examFee?: number | null;
  /** The subject's own arrear fee; blank or zero means it has none. */
  arrearFee?: number | null;
}

/**
 * What one paper costs, and which programme fees were needed but are not set up (those count as zero). The subject's
 * own fee comes first; when it has none, the fee structure of the batch's programme (Setup → Programmes & Branches).
 * Regular: the subject's exam fee, else the programme fee of its category. Arrear: the subject's arrear fee, else what
 * the paper costs as a regular paper (no additional amount: the college charges an arrear like a first appearance).
 * Improvement / additional course: the subject's exam fee, else the programme's improvement fee.
 */
export function paperFee(paper: PaperFeeInput, fees: ApplicationFees): { amount: number; missing: (keyof ApplicationFees)[] } {
  const missing = new Set<keyof ApplicationFees>();
  const need = (key: keyof ApplicationFees): number => {
    const value = fees[key];
    if (value === null) missing.add(key);
    return value ?? 0;
  };
  const category = (): number => {
    switch (paper.category) {
      case 'THEORY':
        return need('theoryFee');
      case 'PRACTICAL':
        return need('practicalRegularFee');
      case 'THEORY_CUM_PRACTICAL':
        // Its own programme fee; a structure set up before that fee existed adds the theory and practical fees.
        return fees.theoryCumPracticalFee ?? need('theoryFee') + need('practicalRegularFee');
      case 'PROJECT_VIVA':
        return need('projectVivaFee');
      case 'INTERNSHIP':
        return need('internshipFee');
      default:
        // Extension activities and SWAYAM courses (examined by SWAYAM / NPTEL) carry no programme examination fee;
        // a fee set on the subject itself still applies.
        return 0;
    }
  };
  // A subject's fee left blank or at zero (the course list leaves it at 0) means it has none of its own.
  const examFee = paper.examFee || null;
  const arrearFee = paper.arrearFee || null;
  let amount: number;
  if (paper.kind === 'IMPROVEMENT') amount = examFee ?? need('improvementFee');
  else if (paper.kind === 'ARREAR') amount = arrearFee ?? examFee ?? category();
  else amount = examFee ?? category();
  return { amount: Math.round(amount * 100) / 100, missing: [...missing] };
}

/* ---------- the fee payment particulars of an application ---------- */

/** The rows of a fee section a paper counts in, by its category. Extension activities and SWAYAM courses carry no fee and count in none. */
export type FeeRowKey = 'theory' | 'practical' | 'theoryCumPractical' | 'softSkill';

export function feeRowOf(category: SubjectCategory): FeeRowKey | null {
  switch (category) {
    case 'THEORY':
      return 'theory';
    case 'PRACTICAL':
      return 'practical';
    case 'THEORY_CUM_PRACTICAL':
      return 'theoryCumPractical';
    case 'PROJECT_VIVA':
    case 'INTERNSHIP':
      return 'softSkill';
    default:
      return null;
  }
}

/** How many papers a row has and what they cost; the amount is null ("--") when there is nothing to pay. */
export interface FeeCount {
  papers: number;
  amount: number | null;
}

export type FeeSection = Record<FeeRowKey, FeeCount>;

/** The "Fee payment particulars" of an application: the regular part (A), the arrear part (B) and the total. Null amounts print as "--". */
export interface ApplicationFeeSummary {
  /** True for a student exempt from the regular fees (7.5% government school quota): part A is not charged. */
  exempt: boolean;
  regular: FeeSection;
  applicationFee: number | null;
  semesterGradeSheetFee: number | null;
  consolidatedGradeSheetFee: number | null;
  universityCertificatesFee: number | null;
  otherFee: number | null;
  subtotalRegular: number | null;
  /** Arrear and improvement papers. */
  arrear: FeeSection;
  subtotalArrear: number | null;
  total: number;
}

export interface FeePaper {
  kind: RegistrationKind;
  category: SubjectCategory;
  /** What the paper costs (see `paperFee`). */
  fee: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const orNull = (n: number) => (n > 0 ? round2(n) : null);

/**
 * The fee payment particulars of one application.
 *  - Part A (regular): the regular papers by category, the application fee and the semester grade sheet fee; in the
 *    final semester of the programme also the consolidated grade sheet and university certificates fees.
 *  - A student with arrear papers only still pays the application and semester grade sheet fees (shown in part A).
 *  - Part B (arrear): arrear and improvement papers by category.
 *  - A student exempt from fees (7.5% quota) pays nothing in part A; the paper counts are still shown. Arrears are charged.
 *  - Extension activities and SWAYAM courses are on the form but carry no fee and count in no row.
 */
export function applicationFeeSummary(
  papers: readonly FeePaper[],
  fees: ApplicationFees,
  options: { exempt: boolean; finalSemester: boolean },
): { summary: ApplicationFeeSummary; missing: (keyof ApplicationFees)[] } {
  const missing = new Set<keyof ApplicationFees>();
  const charge = (key: keyof ApplicationFees): number => {
    if (fees[key] === null) missing.add(key);
    return fees[key] ?? 0;
  };
  const section = (list: readonly FeePaper[], waived: boolean): FeeSection => {
    const rows = { theory: { papers: 0, amount: 0 }, practical: { papers: 0, amount: 0 }, theoryCumPractical: { papers: 0, amount: 0 }, softSkill: { papers: 0, amount: 0 } };
    for (const p of list) {
      const row = feeRowOf(p.category);
      if (!row) continue;
      rows[row].papers += 1;
      rows[row].amount += p.fee;
    }
    const out = {} as FeeSection;
    for (const k of Object.keys(rows) as FeeRowKey[]) out[k] = { papers: rows[k].papers, amount: waived ? null : orNull(rows[k].amount) };
    return out;
  };
  const regularPapers = papers.filter((p) => p.kind === 'REGULAR');
  const repeatPapers = papers.filter((p) => p.kind !== 'REGULAR');
  const anyPaper = papers.length > 0;
  const hasRegular = regularPapers.length > 0;
  const waived = options.exempt;

  const regular = section(regularPapers, waived);
  const arrear = section(repeatPapers, false);
  const partA = (on: boolean, key: keyof ApplicationFees) => (on && !waived ? orNull(charge(key)) : null);
  const applicationFee = partA(anyPaper, 'applicationFee');
  const semesterGradeSheetFee = partA(anyPaper, 'semesterMarksheetFee');
  const consolidatedGradeSheetFee = partA(hasRegular && options.finalSemester, 'consolidatedMarksheetFee');
  const universityCertificatesFee = partA(hasRegular && options.finalSemester, 'universityCertificatesFee');
  const sum = (values: (number | null)[]) => values.reduce<number>((n, v) => n + (v ?? 0), 0);
  const subtotalRegular = orNull(
    sum([...Object.values(regular).map((r) => r.amount), applicationFee, semesterGradeSheetFee, consolidatedGradeSheetFee, universityCertificatesFee]),
  );
  const subtotalArrear = orNull(sum(Object.values(arrear).map((r) => r.amount)));
  return {
    summary: {
      exempt: waived,
      regular,
      applicationFee,
      semesterGradeSheetFee,
      consolidatedGradeSheetFee,
      universityCertificatesFee,
      otherFee: null,
      subtotalRegular,
      arrear,
      subtotalArrear,
      total: round2((subtotalRegular ?? 0) + (subtotalArrear ?? 0)),
    },
    missing: [...missing],
  };
}

/** The heading of the form: "APPLICATION FOR THE END SEMESTER EXAMINATION - NOVEMBER/DECEMBER - 2026". */
export const applicationTitle = (cycle: Pick<CycleOption, 'year' | 'semester' | 'term'>): string =>
  `APPLICATION FOR THE ${cycle.term === 'END_SEMESTER' ? 'END SEMESTER' : 'SUPPLEMENTARY'} EXAMINATION - ${cycle.semester === 'ODD' ? 'NOVEMBER/DECEMBER' : 'APRIL/MAY'} - ${cycle.year}`;

const SEMESTER_WORDS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH', 'ELEVENTH', 'TWELFTH'];
/** 5 → "FIFTH". */
export const semesterWord = (n: number): string => SEMESTER_WORDS[n - 1] ?? String(n);

/* ---------- payloads ---------- */

export interface ApplicationPaper {
  subjectId: number;
  semesterNo: number;
  code: string;
  title: string;
  kind: RegistrationKind;
  /** First appearance for regular papers; re-appearance for arrears and improvements. */
  appearance: 'First appearance' | 'Re-appearance';
  fee: number;
}

export interface ApplicationFeeLine {
  label: string;
  papers: number;
  amount: number;
}

export interface ApplicationForm {
  studentId: number;
  name: string;
  nameInTamil: string;
  registerNo: string;
  admissionNo: string;
  regulation: string;
  programme: string;
  branch: string;
  /** The semester the student is in for this cycle (the roll's), printed as a word: FIFTH. */
  semesterNo: number;
  dateOfBirth: string;
  /** Aadhaar number, guardian line, address lines, state, PIN code, phone and email: empty unless the user has Full access. */
  aadhaarNo: string;
  /** "S/O SAKKARPANI M", "D/O AMLESH M" or "C/O …" for a guardian; empty when no guardian is recorded. */
  guardianLine: string;
  addressLines: string[];
  state: string;
  pinCode: string;
  phone: string;
  email: string;
  classification: 'Regular' | 'Arrear' | 'Regular & Arrear';
  /** "7.5%" for a student of the government school quota (no regular fees), otherwise empty. */
  feeExempt: string;
  papers: ApplicationPaper[];
  feeLines: ApplicationFeeLine[];
  fees: ApplicationFeeSummary;
  feeTotal: number;
  hasPhoto: boolean;
}

export interface ApplicationPicture {
  src: string;
  width: number;
  height: number;
}

export interface ApplicationInstitution {
  name: string;
  affiliation: string;
  approval: string;
  accreditation: string;
  /** The address with the location, state and PIN code. */
  address: string;
  /** The address line exactly as entered (Institution Settings → Address), as the application form prints it. */
  street: string;
  logoLeft: ApplicationPicture | null;
  logoRight: ApplicationPicture | null;
  principalSignature: string | null;
  coeSignature: string | null;
}

export interface ApplicationFilter {
  cycleId: number | null;
  batchYear: number | null;
  branchId: number | null;
  kind: ApplicationKindFilter;
}

export interface ApplicationsData {
  filter: ApplicationFilter;
  /** Batches that have students in the chosen branch, newest first. */
  batches: number[];
  /** True when a nominal roll has been saved for this cycle, batch and branch. */
  rollExists: boolean;
  cycle: CycleOption | null;
  institution: ApplicationInstitution;
  /** The programme's fee rates for the batch, printed in "Examination fee details". */
  rates: ApplicationFees | null;
  forms: ApplicationForm[];
  /** For example "Theory fee is not set for Under Graduate": those fees count as zero on the forms. */
  warnings: string[];
  /** True when addresses and contact details were left out because the user has Read access only. */
  sensitiveHidden: boolean;
}

export interface ApplicationsScreen extends ApplicationsData {
  cycles: CycleOption[];
  branches: BranchOption[];
}
