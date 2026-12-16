import { z } from 'zod';
import type { Gender } from './staff.js';
import type { BranchOption } from './subjects.js';

/* ---------- fixed choices ---------- */

export const HSC_MEDIUMS = [
  { value: 'TAMIL', label: 'Tamil medium' },
  { value: 'OTHER', label: 'Other medium' },
] as const;
export type HscMedium = (typeof HSC_MEDIUMS)[number]['value'];

export const BOARDING_STATUSES = [
  { value: 'DAY_SCHOLAR', label: 'Day scholar' },
  { value: 'HOSTELLER', label: 'Hosteller' },
] as const;
export type BoardingStatus = (typeof BOARDING_STATUSES)[number]['value'];

export const ADMISSION_QUOTAS = [
  { value: 'MANAGEMENT', label: 'Management' },
  { value: 'GOVERNMENT_MERIT', label: 'Government (merit)' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'SEVEN_POINT_FIVE', label: '7.5' },
  { value: 'OTHERS', label: 'Others' },
] as const;
export type AdmissionQuota = (typeof ADMISSION_QUOTAS)[number]['value'];

export const ADMISSION_MODES = [
  { value: 'REGULAR', label: 'Regular' },
  { value: 'REJOIN', label: 'Rejoin' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'LATERAL', label: 'Lateral' },
  { value: 'TRANSFER_CUM_REJOIN', label: 'Transfer cum rejoin' },
] as const;
export type AdmissionMode = (typeof ADMISSION_MODES)[number]['value'];

export const STUDENT_STATUSES = [
  { value: 'ALIVE', label: 'Alive' },
  { value: 'BREAK', label: 'Break' },
  { value: 'DISCONTINUED', label: 'Discontinued' },
] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number]['value'];

export const NCRF_ELIGIBILITIES = [
  { value: 'HSC', label: 'HSC' },
  { value: 'DIPLOMA', label: 'Diploma' },
  { value: 'UG_3', label: 'UG (3)' },
  { value: 'UG_4', label: 'UG (4)' },
] as const;
export type NcrfEligibility = (typeof NCRF_ELIGIBILITIES)[number]['value'];

/** The photo is a passport-size picture: small, and one of these formats. */
export const STUDENT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const STUDENT_PHOTO_MAX_BYTES = 1024 * 1024;

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/**
 * Parent contact details and government identification numbers: only people with Full access to
 * Students see or change these.
 */
export const SENSITIVE_STUDENT_FIELDS = [
  'guardianName', 'guardianRelation', 'doorNoStreet', 'townTaluk', 'cityDistrict', 'state', 'country', 'pinCode', 'phone', 'email',
  'aadhaarNo', 'nameInAadhaar', 'emisNo', 'umisNo', 'nadAbcId',
] as const;

/* ---------- the student record, as the form edits it ---------- */

export interface StudentFields {
  admissionNo: string;
  /** yyyy-mm-dd, or empty */
  admissionDate: string;
  rollNo: string;
  section: string;
  registerNo: string;
  name: string;
  initial: string;
  nameInTamil: string;
  nameInUnicode: string;
  gender: Gender | null;
  bloodGroup: string;
  dateOfBirth: string;
  hscMedium: HscMedium | null;
  partISelectedId: number | null;
  nationality: string;
  religion: string;
  community: string;
  caste: string;
  guardianName: string;
  guardianRelation: string;
  doorNoStreet: string;
  townTaluk: string;
  cityDistrict: string;
  state: string;
  country: string;
  pinCode: string;
  phone: string;
  email: string;
  aadhaarNo: string;
  nameInAadhaar: string;
  emisNo: string;
  umisNo: string;
  nadAbcId: string;
  boardingStatus: BoardingStatus | null;
  admissionQuota: AdmissionQuota | null;
  admissionMode: AdmissionMode;
  semesterAdmitted: number | null;
  regulation: string;
  status: StudentStatus;
  statusSemester: number | null;
  ncrfEligibility: NcrfEligibility | null;
  remarks: string;
  specialization: string;
}

export function emptyStudent(): StudentFields {
  return {
    admissionNo: '',
    admissionDate: '',
    rollNo: '',
    section: '',
    registerNo: '',
    name: '',
    initial: '',
    nameInTamil: '',
    nameInUnicode: '',
    gender: null,
    bloodGroup: '',
    dateOfBirth: '',
    hscMedium: null,
    partISelectedId: null,
    nationality: '',
    religion: '',
    community: '',
    caste: '',
    guardianName: '',
    guardianRelation: '',
    doorNoStreet: '',
    townTaluk: '',
    cityDistrict: '',
    state: '',
    country: '',
    pinCode: '',
    phone: '',
    email: '',
    aadhaarNo: '',
    nameInAadhaar: '',
    emisNo: '',
    umisNo: '',
    nadAbcId: '',
    boardingStatus: null,
    admissionQuota: null,
    admissionMode: 'REGULAR',
    semesterAdmitted: null,
    regulation: '',
    status: 'ALIVE',
    statusSemester: null,
    ncrfEligibility: null,
    remarks: '',
    specialization: '',
  };
}

/* ---------- validation ---------- */

const text = (label: string, max: number) =>
  z.string().trim().max(max, { error: `${label} can be up to ${max} characters` });
/** The earliest date of birth accepted, everywhere a date of birth is entered. The latest is today. */
export const DOB_MIN = '1940-01-01';

/** True for a yyyy-mm-dd string that is a real calendar date (31 February is not). */
export function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(0);
  check.setUTCFullYear(y, mo - 1, d); // not Date.UTC, which reads years 0-99 as 1900-1999
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === d;
}

/** Today as yyyy-mm-dd, in the runtime's local time. */
export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Why a yyyy-mm-dd date of birth is not acceptable, or null when it is. */
export function dateOfBirthError(iso: string): string | null {
  if (!isRealDate(iso)) return 'Enter a valid date of birth (that date does not exist)';
  if (iso < DOB_MIN || iso > todayIso()) return `The date of birth must be between ${DOB_MIN.split('-').reverse().join('-')} and today`;
  return null;
}

const date = (label: string) =>
  z.union([
    z.literal(''),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: `Enter ${label} as a date` })
      .refine(isRealDate, { error: `Enter ${label} as a date that exists` }),
  ]);
const semester = (label: string) =>
  z
    .number({ error: `Enter ${label} as a number` })
    .int({ error: `${label} must be a whole number` })
    .min(1, { error: `${label} must be at least 1` })
    .max(20, { error: `${label} cannot be more than 20` })
    .nullable();

export const studentFieldsSchema = z
  .object({
    admissionNo: z.string().trim().toUpperCase().min(1, { error: 'Enter the admission number' }).max(30, { error: 'The admission number can be up to 30 characters' }),
    admissionDate: date('the admission date'),
    rollNo: text('The roll number', 30),
    section: text('The section', 10),
    registerNo: text('The register number', 30),
    name: z.string().trim().min(1, { error: 'Enter the student name' }).max(120, { error: 'The name can be up to 120 characters' }),
    initial: text('The initial', 20),
    nameInTamil: text('The name in Tamil', 200),
    nameInUnicode: text('The name in Unicode', 200),
    gender: z.enum(['MALE', 'FEMALE']).nullable(),
    bloodGroup: z.union([z.literal(''), z.enum(BLOOD_GROUPS)]),
    dateOfBirth: date('the date of birth'),
    hscMedium: z.enum(['TAMIL', 'OTHER']).nullable(),
    partISelectedId: z.number({ error: 'Choose a value from the list' }).int().positive().nullable(),
    nationality: text('Nationality', 60),
    religion: text('Religion', 60),
    community: text('Community', 60),
    caste: text('Caste', 60),
    guardianName: text('The parent / guardian name', 120),
    guardianRelation: text('The parent relation', 30),
    doorNoStreet: text('The door number and street', 200),
    townTaluk: text('The town / taluk', 120),
    cityDistrict: text('The city / district', 120),
    state: text('The state', 60),
    country: text('The country', 60),
    pinCode: text('The PIN code', 12),
    phone: text('The phone number', 40),
    email: text('The email', 120),
    aadhaarNo: text('The Aadhaar number', 20),
    nameInAadhaar: text('The name in Aadhaar', 120),
    emisNo: text('The EMIS number', 40),
    umisNo: text('The UMIS number', 40),
    nadAbcId: text('The NAD ABC ID', 40),
    boardingStatus: z.enum(['DAY_SCHOLAR', 'HOSTELLER']).nullable(),
    admissionQuota: z.enum(['MANAGEMENT', 'GOVERNMENT_MERIT', 'SPORTS', 'SEVEN_POINT_FIVE', 'OTHERS']).nullable(),
    admissionMode: z.enum(['REGULAR', 'REJOIN', 'TRANSFER', 'LATERAL', 'TRANSFER_CUM_REJOIN']),
    semesterAdmitted: semester('The semester admitted'),
    regulation: text('Regulation', 40),
    status: z.enum(['ALIVE', 'BREAK', 'DISCONTINUED']),
    statusSemester: semester('The status semester'),
    ncrfEligibility: z.enum(['HSC', 'DIPLOMA', 'UG_3', 'UG_4']).nullable(),
    remarks: text('Remarks', 500),
    specialization: text('Specialization', 120),
  })
  .superRefine((s, ctx) => {
    if (s.dateOfBirth !== '' && isRealDate(s.dateOfBirth)) {
      const problem = dateOfBirthError(s.dateOfBirth);
      if (problem) ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: problem });
    }
    if (s.email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email address' });
    }
    if (s.aadhaarNo !== '' && !/^\d{12}$/.test(s.aadhaarNo.replaceAll(' ', ''))) {
      ctx.addIssue({ code: 'custom', path: ['aadhaarNo'], message: 'The Aadhaar number must be 12 digits' });
    }
  });

export const studentCreateSchema = studentFieldsSchema.safeExtend({
  academicYear: z.number({ error: 'Choose the academic year' }).int().min(2000, { error: 'Enter a valid academic year' }).max(2100, { error: 'Enter a valid academic year' }),
  branchId: z.number({ error: 'Choose the branch' }).int().positive(),
});
export type StudentCreateInput = z.infer<typeof studentCreateSchema>;

/** Year and branch do not change by editing; moving a student is a transfer or rejoin. */
export const studentUpdateSchema = studentFieldsSchema;
export type StudentUpdateInput = z.infer<typeof studentUpdateSchema>;

/* ---------- screen payloads ---------- */

/** A row in the left-hand list. */
export interface StudentNode {
  id: number;
  admissionNo: string;
  name: string;
  dateOfBirth: string;
  gender: Gender | null;
  registerNo: string;
  section: string;
  status: StudentStatus;
}

export interface StudentDetail extends StudentFields {
  id: number;
  academicYear: number;
  branchId: number;
  /** When the photo was last set; null when the student has none. Changes whenever the photo does, so it can key a cache. */
  photoUpdatedAt: string | null;
  /** True when parent contact and identification numbers were left out (Read access only). */
  sensitiveHidden: boolean;
  updatedAt: string;
}

export interface StudentsList {
  academicYear: number;
  branchId: number | null;
  students: StudentNode[];
  /** The first student of the list, so choosing a filter needs no second call. */
  selected: StudentDetail | null;
}

export interface StudentsScreen extends StudentsList {
  branches: BranchOption[];
  years: number[];
  /** Regulations to choose from (Setup → Entity Setting). */
  regulations: number[];
  /** Choices for "Part I selected". */
  partOneOptions: { id: number; name: string }[];
}
