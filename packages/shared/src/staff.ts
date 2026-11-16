import { z } from 'zod';
import type { BranchOption } from './subjects.js';

/* ---------- fixed choices ---------- */

export const STAFF_CATEGORIES = [
  { value: 'INTERNAL', label: 'Internal' },
  { value: 'EXTERNAL', label: 'External' },
] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number]['value'];

export const GENDERS = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
] as const;
export type Gender = (typeof GENDERS)[number]['value'];

export const STAFF_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'RELIEVED', label: 'Relieved' },
  { value: 'RETIRED', label: 'Retired' },
] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number]['value'];

export const ENTRY_MODES = [
  { value: 'STRICT', label: 'Strict mode' },
  { value: 'LEGACY', label: 'Legacy mode' },
] as const;
export type EntryMode = (typeof ENTRY_MODES)[number]['value'];

export const PREFERRED_CONTACTS = [
  { value: 'COLLEGE', label: 'College' },
  { value: 'RESIDENTIAL', label: 'Residential' },
] as const;
export type PreferredContact = (typeof PREFERRED_CONTACTS)[number]['value'];

/** Examination activities a staff member can be given, separately for UG and PG. */
export const EXAM_PREFERENCES = [
  { key: 'valuation', label: 'Valuation' },
  { key: 'practical', label: 'Practical' },
  { key: 'qpSetting', label: 'Q.P. setting' },
  { key: 'viva', label: 'Viva' },
] as const;
export type ExamPreferenceKey = (typeof EXAM_PREFERENCES)[number]['key'];
export type PreferenceField = `${ExamPreferenceKey}${'Ug' | 'Pg'}`;

/** Contact and bank details: only people with Full access to Staff see or change these. */
export const SENSITIVE_STAFF_FIELDS = [
  'collegeAddress', 'collegePin', 'collegePhone', 'collegeEmail',
  'residentialAddress', 'residentialPin', 'residentialPhone', 'residentialEmail',
  'bankAccountNumber', 'bankAccountName', 'bankName', 'bankBranch', 'ifscCode',
] as const;

/** A subject this person handles, set from the Subjects screen or from the staff screen. */
export interface HandledSubject {
  subjectId: number;
  academicYear: number;
  branch: string;
  code: string;
  name: string;
  section: string;
}

/** A subject to pick from when giving someone subjects to handle. */
export interface SubjectOption {
  id: number;
  code: string;
  name: string;
  semesterNo: number | null;
}

/* ---------- the staff record, as the form edits it ---------- */

export interface StaffFields {
  category: StaffCategory;
  name: string;
  code: string;
  gender: Gender | null;
  /** yyyy-mm-dd, or empty */
  dateOfBirth: string;
  dateOfRetirement: string;
  qualification: string;
  designation: string;
  yearsOfExperience: number | null;
  departmentId: number | null;
  boardId: number | null;
  institution: string;
  location: string;
  fare: number | null;
  distanceKm: number | null;
  collegeAddress: string;
  collegePin: string;
  collegePhone: string;
  collegeEmail: string;
  residentialAddress: string;
  residentialPin: string;
  residentialPhone: string;
  residentialEmail: string;
  preferredContact: PreferredContact;
  valuationUg: boolean;
  valuationPg: boolean;
  practicalUg: boolean;
  practicalPg: boolean;
  qpSettingUg: boolean;
  qpSettingPg: boolean;
  vivaUg: boolean;
  vivaPg: boolean;
  bankAccountNumber: string;
  bankAccountName: string;
  bankName: string;
  bankBranch: string;
  ifscCode: string;
  loginId: string;
  status: StaffStatus;
  internalMarkEntryMode: EntryMode;
  attendanceEntryMode: EntryMode;
  /** The subjects this person handles (year, course, code and name are for display; only the id and section are saved). */
  handling: HandledSubject[];
}

export function emptyStaff(): StaffFields {
  return {
    category: 'INTERNAL',
    name: '',
    code: '',
    gender: null,
    dateOfBirth: '',
    dateOfRetirement: '',
    qualification: '',
    designation: '',
    yearsOfExperience: null,
    departmentId: null,
    boardId: null,
    institution: '',
    location: '',
    fare: null,
    distanceKm: null,
    collegeAddress: '',
    collegePin: '',
    collegePhone: '',
    collegeEmail: '',
    residentialAddress: '',
    residentialPin: '',
    residentialPhone: '',
    residentialEmail: '',
    preferredContact: 'COLLEGE',
    valuationUg: false,
    valuationPg: false,
    practicalUg: false,
    practicalPg: false,
    qpSettingUg: false,
    qpSettingPg: false,
    vivaUg: false,
    vivaPg: false,
    bankAccountNumber: '',
    bankAccountName: '',
    bankName: '',
    bankBranch: '',
    ifscCode: '',
    loginId: '',
    status: 'ACTIVE',
    internalMarkEntryMode: 'STRICT',
    attendanceEntryMode: 'STRICT',
    handling: [],
  };
}

/* ---------- validation ---------- */

const text = (label: string, max: number) =>
  z.string().trim().max(max, { error: `${label} can be up to ${max} characters` });
const date = (label: string) =>
  z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: `Enter ${label} as a date` })]);
const optionalId = z.number({ error: 'Choose a value from the list' }).int().positive().nullable();

export const staffFieldsSchema = z
  .object({
    category: z.enum(['INTERNAL', 'EXTERNAL']),
    name: z.string().trim().min(1, { error: 'Enter the staff name' }).max(120, { error: 'The name can be up to 120 characters' }),
    code: text('The code', 30),
    gender: z.enum(['MALE', 'FEMALE']).nullable(),
    dateOfBirth: date('the date of birth'),
    dateOfRetirement: date('the date of retirement'),
    qualification: text('Qualification', 120),
    designation: text('Designation', 120),
    yearsOfExperience: z
      .number({ error: 'Enter the years of experience as a number' })
      .min(0, { error: 'Experience cannot be negative' })
      .max(80, { error: 'Experience cannot be more than 80 years' })
      .nullable(),
    departmentId: optionalId,
    boardId: optionalId,
    institution: text('Institution', 200),
    location: text('Location', 120),
    fare: z.number({ error: 'Enter the fare as a number' }).min(0, { error: 'The fare cannot be negative' }).max(100_000_000, { error: 'That fare is too large' }).nullable(),
    distanceKm: z.number({ error: 'Enter the distance as a number' }).int({ error: 'The distance must be a whole number' }).min(0, { error: 'The distance cannot be negative' }).max(100_000, { error: 'That distance is too large' }).nullable(),
    collegeAddress: text('The college address', 500),
    collegePin: text('The college PIN code', 12),
    collegePhone: text('The college phone number', 40),
    collegeEmail: text('The college email', 120),
    residentialAddress: text('The residential address', 500),
    residentialPin: text('The residential PIN code', 12),
    residentialPhone: text('The residential phone number', 40),
    residentialEmail: text('The residential email', 120),
    preferredContact: z.enum(['COLLEGE', 'RESIDENTIAL']),
    valuationUg: z.boolean(),
    valuationPg: z.boolean(),
    practicalUg: z.boolean(),
    practicalPg: z.boolean(),
    qpSettingUg: z.boolean(),
    qpSettingPg: z.boolean(),
    vivaUg: z.boolean(),
    vivaPg: z.boolean(),
    bankAccountNumber: text('The account number', 40),
    bankAccountName: text('The account name', 120),
    bankName: text('The bank name', 120),
    bankBranch: text('The branch', 120),
    ifscCode: text('The IFSC code', 20),
    loginId: text('The login ID', 40),
    status: z.enum(['ACTIVE', 'RELIEVED', 'RETIRED']),
    internalMarkEntryMode: z.enum(['STRICT', 'LEGACY']),
    attendanceEntryMode: z.enum(['STRICT', 'LEGACY']),
    /** Leave out to keep the current subjects as they are; send a list (even an empty one) to replace them. */
    handling: z
      .array(
        z.object({
          subjectId: z.number({ error: 'Choose the subject' }).int().positive(),
          section: text('The section', 10),
        }),
      )
      .max(300, { error: 'A person can handle up to 300 subject rows' })
      .optional(),
  })
  .superRefine((s, ctx) => {
    for (const key of ['collegeEmail', 'residentialEmail'] as const) {
      if (s[key] !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s[key])) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Enter a valid email address' });
      }
    }
    const seen = new Set<string>();
    (s.handling ?? []).forEach((h, i) => {
      const key = `${h.subjectId}:${h.section}`;
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['handling', i], message: 'The same subject and section is listed twice' });
      seen.add(key);
    });
    if (s.dateOfBirth !== '' && s.dateOfRetirement !== '' && s.dateOfRetirement < s.dateOfBirth) {
      ctx.addIssue({ code: 'custom', path: ['dateOfRetirement'], message: 'The retirement date cannot be before the date of birth' });
    }
  });

export const staffCreateSchema = staffFieldsSchema;
export const staffUpdateSchema = staffFieldsSchema;
export type StaffInput = z.infer<typeof staffFieldsSchema>;

/* ---------- screen payloads ---------- */

/** A row in the left-hand list. */
export interface StaffNode {
  id: number;
  name: string;
  code: string;
  category: StaffCategory;
  status: StaffStatus;
  departmentId: number | null;
  /** Department name, or the board's name when there is no department. */
  departmentOrBoard: string;
  institution: string;
}

export interface StaffDetail extends StaffFields {
  id: number;
  /** True when contact and bank details were left out because the user has Read access only. */
  sensitiveHidden: boolean;
  updatedAt: string;
}

export interface StaffScreen {
  staff: StaffNode[];
  boards: { id: number; name: string }[];
  departments: { id: number; name: string }[];
  /** For giving someone subjects to handle: the years that have subjects, and the courses. */
  subjectYears: number[];
  branches: BranchOption[];
  selected: StaffDetail | null;
}
