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

export interface PaperFeeInput {
  kind: RegistrationKind;
  category: SubjectCategory;
  /** The subject's own exam fee, when it has one: it replaces the fee of its category. */
  examFee: number | null;
  /** The subject's own arrear fee, when it has one: it replaces the whole fee of an arrear paper. */
  arrearFee: number | null;
}

/**
 * What one paper costs, and which programme fees were needed but are not set up (those count as zero).
 * Regular: the subject's own exam fee, else the fee of its category. Arrear: the subject's own arrear fee, else the
 * regular fee plus the additional arrear fee. Improvement: the improvement fee.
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
        return need('theoryFee') + need('practicalRegularFee');
      case 'PROJECT_VIVA':
        return need('projectVivaFee');
      case 'INTERNSHIP':
        return need('internshipFee');
      default:
        return 0; // extension activities carry no examination fee
    }
  };
  let amount: number;
  if (paper.kind === 'IMPROVEMENT') amount = need('improvementFee');
  else if (paper.kind === 'ARREAR') amount = paper.arrearFee ?? (paper.examFee ?? category()) + need('arrearPerPaperFee');
  else amount = paper.examFee ?? category();
  return { amount: Math.round(amount * 100) / 100, missing: [...missing] };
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
