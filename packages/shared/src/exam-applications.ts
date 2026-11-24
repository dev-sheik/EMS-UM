import type { CycleOption, RegistrationKind } from './nominal-roll.js';
import type { BranchOption, SubjectCategory } from './subjects.js';

export type ApplicationKindFilter = 'REGULAR' | 'ARREAR' | 'BOTH';

/** The fees of a programme level (Setup → Programmes & Branches) that an examination application uses. Empty ones are null. */
export interface ApplicationFees {
  applicationFee: number | null;
  theoryFee: number | null;
  practicalRegularFee: number | null;
  projectVivaFee: number | null;
  internshipFee: number | null;
  arrearPerPaperFee: number | null;
  improvementFee: number | null;
}

export const FEE_NAME: Record<keyof ApplicationFees, string> = {
  applicationFee: 'Application fee',
  theoryFee: 'Theory fee',
  practicalRegularFee: 'Practical fee',
  projectVivaFee: 'Project / viva voce fee',
  internshipFee: 'Internship fee',
  arrearPerPaperFee: 'Additional fee to arrears per paper',
  improvementFee: 'Improvement fee',
};

/** The admission quota whose students pay only the additional arrear fee per paper (COE rule). */
export const ARREAR_ONLY_QUOTA = 'SEVEN_POINT_FIVE';
const isArrearOnlyQuota = (quota: string | null | undefined): boolean => quota === ARREAR_ONLY_QUOTA;

export interface PaperFeeInput {
  kind: RegistrationKind;
  category: SubjectCategory;
  /** The student's admission quota (students.admissionQuota). The 7.5 quota pays no regular, improvement, application or other fee: only the additional arrear fee per arrear paper. */
  quota?: string | null;
  /** The subject's own exam fee (Setup → Subjects); blank or zero means it has none. */
  examFee?: number | null;
  /** The subject's own arrear fee; blank or zero means it has none. */
  arrearFee?: number | null;
}

/**
 * What one paper costs, and which programme fees were needed but are not set up (those count as zero). The subject's
 * own fee comes first; when it has none, the fee structure of the batch's programme (Setup → Programmes & Branches).
 * Regular: the subject's exam fee, else the programme fee of its category. Arrear: the subject's arrear fee, else the
 * regular fee plus the programme's additional fee to arrears per paper. Improvement / additional course: the subject's
 * exam fee, else the programme's improvement fee.
 *
 * Two exemptions come first (COE): a SWAYAM paper costs nothing of any kind (the subject's own fees are ignored), and a
 * student of the 7.5 quota pays only the programme's additional fee to arrears per arrear paper (nothing for regular
 * and improvement papers; the subject's own fees and the category fee are ignored).
 */
export function paperFee(paper: PaperFeeInput, fees: ApplicationFees): { amount: number; missing: (keyof ApplicationFees)[] } {
  const missing = new Set<keyof ApplicationFees>();
  const need = (key: keyof ApplicationFees): number => {
    const value = fees[key];
    if (value === null) missing.add(key);
    return value ?? 0;
  };
  if (paper.category === 'SWAYAM') return { amount: 0, missing: [] };
  if (isArrearOnlyQuota(paper.quota)) {
    const amount = paper.kind === 'ARREAR' ? need('arrearPerPaperFee') : 0;
    return { amount: Math.round(amount * 100) / 100, missing: [...missing] };
  }
  const category = (): number => {
    switch (paper.category) {
      case 'THEORY':
        return need('theoryFee');
      case 'PRACTICAL':
        return need('practicalRegularFee');
      case 'THEORY_CUM_PRACTICAL':
        return need('theoryFee') + need('practicalRegularFee');
      case 'PROJECT_VIVA':
        return need('projectVivaFee');
      case 'INTERNSHIP':
        return need('internshipFee');
      default:
        // Extension activities carry no programme examination fee; a fee set on the subject itself still applies.
        // (SWAYAM courses never reach here: they cost nothing, see above.)
        return 0;
    }
  };
  // A subject's fee left blank or at zero (the course list leaves it at 0) means it has none of its own.
  const examFee = paper.examFee || null;
  const arrearFee = paper.arrearFee || null;
  let amount: number;
  if (paper.kind === 'IMPROVEMENT') amount = examFee ?? need('improvementFee');
  else if (paper.kind === 'ARREAR') amount = arrearFee ?? (examFee ?? category()) + need('arrearPerPaperFee');
  else amount = examFee ?? category();
  return { amount: Math.round(amount * 100) / 100, missing: [...missing] };
}

/**
 * The application fee of one form (one student): the programme's application fee, charged once, except that it is zero for a
 * student of the 7.5 quota and for a form whose papers are all SWAYAM. A form that mixes SWAYAM and ordinary papers is charged the fee
 * once (PROVISIONAL: the COE has not decided this mixed case yet, and no gating test depends on it).
 */
export function applicationFeeFor(
  papers: readonly { category: SubjectCategory }[],
  quota: string | null | undefined,
  fees: ApplicationFees,
): { amount: number; missing: (keyof ApplicationFees)[] } {
  if (isArrearOnlyQuota(quota)) return { amount: 0, missing: [] };
  if (papers.length > 0 && papers.every((p) => p.category === 'SWAYAM')) return { amount: 0, missing: [] };
  return { amount: fees.applicationFee ?? 0, missing: fees.applicationFee === null ? ['applicationFee'] : [] };
}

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
  dateOfBirth: string;
  /** Address lines, phone and email: empty unless the user has Full access. */
  addressLines: string[];
  phone: string;
  email: string;
  classification: 'Regular' | 'Arrear' | 'Regular & Arrear';
  papers: ApplicationPaper[];
  feeLines: ApplicationFeeLine[];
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
  address: string;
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
