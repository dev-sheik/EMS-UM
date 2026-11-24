import { z } from 'zod';

export type SettingValue = string | number | boolean | null;
export type SettingType = 'text' | 'number' | 'amount' | 'boolean' | 'select' | 'date' | 'image' | 'password';

/** Stands in for a saved password: the real value is never sent to the browser. */
export const SECRET_MASK = '••••••••';

/** Pictures (logos, signatures) are kept as small data URLs; this is the longest one accepted. */
export const MAX_IMAGE_DATA_URL_LENGTH = 400_000;
export const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export interface SettingDef {
  key: string;
  label: string;
  type: SettingType;
  default: SettingValue;
  options?: readonly { value: string; label: string }[];
  min?: number;
  max?: number;
  maxLength?: number;
  /** Text must match this expression (an empty value is always allowed). */
  pattern?: string;
  patternMessage?: string;
  /** Show a numeric keypad on phones. */
  numeric?: boolean;
  /** A number or amount that may be left empty. */
  optional?: boolean;
  /** Text shown in a larger box that can hold several lines. */
  multiline?: boolean;
  help?: string;
}

export interface SettingSection {
  title?: string;
  fields: readonly SettingDef[];
}

export type GroupKind = 'form' | 'rates' | 'cycles';

export interface SettingGroup {
  id: string;
  name: string;
  sub: string;
  kind: GroupKind;
  sections: readonly SettingSection[];
}

export type SettingsScope = 'institution' | 'exam';

/* ---------- small builders, to keep the catalog readable ---------- */

const text = (key: string, label: string, extra: Partial<SettingDef> = {}): SettingDef => ({
  key, label, type: 'text', default: '', ...extra,
});
const num = (key: string, label: string, min: number, max: number, def: number | null, extra: Partial<SettingDef> = {}): SettingDef => ({
  key, label, type: 'number', default: def, min, max, optional: def === null, ...extra,
});
const amount = (key: string, label: string): SettingDef => ({
  key, label, type: 'amount', default: null, optional: true,
});
const flag = (key: string, label: string, def = false, help?: string): SettingDef => ({
  key, label, type: 'boolean', default: def, help,
});
const pick = (key: string, label: string, options: SettingDef['options'], def: string): SettingDef => ({
  key, label, type: 'select', default: def, options,
});
const day = (key: string, label: string): SettingDef => ({ key, label, type: 'date', default: '' });
const secret = (key: string, label: string, help?: string): SettingDef => ({
  key, label, type: 'password', default: '', maxLength: 100, help,
});
/** A picture; empty until one is uploaded. */
const picture = (key: string, label: string, help?: string): SettingDef => ({
  key, label, type: 'image', default: '', help,
});

const SEMESTERS = [
  { value: 'ODD', label: 'Odd' },
  { value: 'EVEN', label: 'Even' },
] as const;
const DAY_ORDERS = [
  { value: '1', label: 'I' },
  { value: '2', label: 'II' },
  { value: '3', label: 'III' },
  { value: '4', label: 'IV' },
  { value: '5', label: 'V' },
] as const;
const ORDER = [
  { value: 'DESC', label: 'Descending' },
  { value: 'ASC', label: 'Ascending' },
] as const;

/* ---------- Institution Settings ---------- */

export const INSTITUTION_GROUPS: readonly SettingGroup[] = [
  {
    id: 'details',
    name: 'Institution details',
    sub: 'Name, address, contacts and configuration',
    kind: 'form',
    sections: [
      {
        title: 'Institution details',
        fields: [
          text('institution.name', 'Name of the institution'),
          text('institution.code', 'Institution code', {
            maxLength: 4, pattern: '^\\d{4}$', patternMessage: 'Enter exactly 4 digits', numeric: true,
            help: 'The 4-digit code the register numbers start with, for example 7312.',
          }),
          text('institution.shortName', 'Short name of the institution', {
            maxLength: 12, pattern: '^[A-Za-z0-9]{1,12}$', patternMessage: 'Use letters and digits only, up to 12',
            help: 'Starts the reference numbers of letters, for example SRIET in SRIET/COE/2026/417.',
          }),
          text('institution.affiliation', 'Affiliation'),
          text('institution.approval', 'Approval'),
          text('institution.accreditation', 'Accreditation'),
          text('institution.address', 'Address', { maxLength: 300 }),
          text('institution.location', 'Location'),
          text('institution.state', 'State'),
          text('institution.pincode', 'Pincode', {
            maxLength: 6, pattern: '^\\d{6}$', patternMessage: 'Enter exactly 6 digits', numeric: true,
          }),
          text('institution.phone', 'Phone number'),
          text('institution.phoneAlternate', 'Alternate phone number'),
          text('institution.fax', 'Fax number'),
          text('institution.website', 'Website'),
          text('institution.email', 'Email address'),
          secret('institution.emailPassword', 'Email password', 'Used to send mail from the address above. Saved passwords are never shown.'),
          num('institution.yearEstablished', 'Year of establishment', 1800, 2100, null),
          text('institution.registration', 'Registration number'),
          day('institution.registrationDate', 'Registration date'),
        ],
      },
      {
        title: 'Institution configuration',
        fields: [
          pick('institution.enrolment', 'Enrolment', [
            { value: 'CO_EDUCATION', label: 'Co-education' },
            { value: 'WOMENS', label: "Women's" },
          ], 'CO_EDUCATION'),
          pick('institution.category', 'Category of institution', [
            { value: 'ENGINEERING', label: 'Engineering' },
            { value: 'ARTS_SCIENCE', label: 'Arts and Science' },
            { value: 'POLYTECHNIC', label: 'Polytechnic' },
            { value: 'MANAGEMENT', label: 'Management' },
          ], 'ENGINEERING'),
          pick('institution.photoMapping', 'Map student photo using', [
            { value: 'ADMISSION_NUMBER', label: 'Admission number' },
            { value: 'ROLL_NUMBER', label: 'Roll number' },
            { value: 'REGISTER_NUMBER', label: 'Register number' },
          ], 'REGISTER_NUMBER'),
          num('institution.admissionStartMonth', 'Admission starting month (1 to 12)', 1, 12, null),
          text('institution.principalName', 'Name of the Principal'),
          text('institution.coeName', 'Name of the Controller of Examinations'),
        ],
      },
      {
        title: 'Institution logos',
        fields: [
          picture('institution.logoLeft', 'Institution logo (left side)'),
          num('institution.logoLeftWidth', 'Left logo width (px)', 1, 1000, 80),
          num('institution.logoLeftHeight', 'Left logo height (px)', 1, 1000, 80),
          picture('institution.logoRight', 'Institution logo (right side)'),
          num('institution.logoRightWidth', 'Right logo width (px)', 1, 1000, 80),
          num('institution.logoRightHeight', 'Right logo height (px)', 1, 1000, 80),
        ],
      },
      {
        title: 'Signatures',
        fields: [
          picture('institution.principalSignature', "Principal's signature"),
          flag('institution.principalSignatureOnMarkStatement', "Use the Principal's signature in mark statement printing"),
          picture('institution.coeSignature', "Controller of Examinations' signature"),
          flag('institution.coeSignatureOnMarkStatement', "Use the Controller's signature in mark statement printing", true),
        ],
      },
    ],
  },
  {
    id: 'attendance',
    name: 'Attendance calendar',
    sub: 'Semester, dates and working days',
    kind: 'form',
    sections: [
      {
        fields: [
          num('attendance.academicYear', 'Academic year', 2000, 2100, null),
          pick('attendance.semester', 'Semester', SEMESTERS, 'ODD'),
          day('attendance.from', 'From'),
          day('attendance.to', 'To'),
          day('attendance.date', 'Attendance date'),
          pick('attendance.dayOrder', 'Day order', DAY_ORDERS, '1'),
          num('attendance.workingDaysPerWeek', 'Working days per week', 1, 7, null),
          num('attendance.hoursPerDay', 'Hours per day', 1, 12, null),
          num('attendance.permitDays', 'Days allowed for entering attendance', 0, 60, null),
        ],
      },
    ],
  },
  {
    id: 'fees',
    name: 'Question paper and valuation fees',
    sub: 'Per paper and per script amounts',
    kind: 'form',
    sections: [
      {
        fields: [
          amount('fees.qpSettingUg', 'Question paper setting fee, UG'),
          amount('fees.qpSettingPg', 'Question paper setting fee, PG'),
          amount('fees.qpPostage', 'Question paper setting postal charges'),
          amount('fees.schemePerSet', 'Scheme of valuation, per set'),
          amount('fees.qpTranslation', 'Question paper translation fee'),
          amount('fees.theoryValuationUg', 'UG theory valuation fee, per script'),
          amount('fees.theoryValuationPg', 'PG theory valuation fee, per script'),
          amount('fees.minValuationUgPerDay', 'Minimum UG valuation fee, per day'),
          amount('fees.minValuationPgPerDay', 'Minimum PG valuation fee, per day'),
        ],
      },
    ],
  },
  {
    id: 'rates',
    name: 'Remuneration rates',
    sub: 'Claims and allowances for exam duties',
    kind: 'rates',
    sections: [],
  },
  {
    id: 'switches',
    name: 'Module switches',
    sub: 'Turn portals and features on or off',
    kind: 'form',
    sections: [
      {
        title: 'Internal staff',
        fields: [
          flag('switch.internal.attendance', 'Attendance module'),
          flag('switch.internal.marks', 'Internal marks module'),
          flag('switch.internal.questionBank', 'Question bank module'),
        ],
      },
      {
        title: 'External staff',
        fields: [
          flag('switch.external.marks', 'External marks module'),
          flag('switch.external.registerNumbered', 'Register numbered entry'),
          flag('switch.external.dummyNumbered', 'Dummy numbered entry'),
        ],
      },
      {
        title: 'Student portal',
        fields: [
          flag('switch.student.login', 'Student login'),
          flag('switch.student.revaluation', 'Revaluation and retotal apply link'),
          flag('switch.student.quickResult', 'Quick result link'),
          flag('switch.student.hallTicketCurrent', 'Hall ticket link for current students'),
          flag('switch.student.hallTicketOutgone', 'Hall ticket for outgone students'),
          flag('switch.student.applicationCurrent', 'Exam application link for current students'),
          flag('switch.student.applicationOutgone', 'Exam application link for outgone students'),
        ],
      },
      {
        title: 'Online examination',
        fields: [flag('switch.online.portal', 'Online examination portal')],
      },
    ],
  },
];

/* ---------- Exam Settings ---------- */

export const EXAM_GROUPS: readonly SettingGroup[] = [
  {
    id: 'cycles',
    name: 'Exam cycles',
    sub: 'Year, semester and term; choose the current one',
    kind: 'cycles',
    sections: [],
  },
  {
    id: 'registration',
    name: 'Registration',
    sub: 'Subject registration rules',
    kind: 'form',
    sections: [
      {
        fields: [
          num('exam.accPerSemester', 'Additional credit courses offered per semester', 0, 20, null),
          flag('exam.enrollMandatory', 'Enrol regular and arrear subjects mandatorily'),
          num('exam.registerOrderChars', 'Order register numbers by this many right-side characters (0 to 4)', 0, 4, 0),
        ],
      },
    ],
  },
  {
    id: 'timetable',
    name: 'Timetable',
    sub: 'Semester order in each session',
    kind: 'form',
    sections: [
      {
        fields: [
          pick('exam.forenoonOrder', 'Forenoon timetable semester order', ORDER, 'DESC'),
          pick('exam.afternoonOrder', 'Afternoon timetable semester order', ORDER, 'DESC'),
          text('exam.forenoonTime', 'Forenoon session timing', { default: '09:30 AM TO 12:30 PM', maxLength: 40, help: 'Printed on the examiner appointment order.' }),
          text('exam.afternoonTime', 'Afternoon session timing', { default: '01:30 PM TO 04:30 PM', maxLength: 40, help: 'Printed on the examiner appointment order.' }),
        ],
      },
    ],
  },
  {
    id: 'precision',
    name: 'Marks and grading precision',
    sub: 'Decimal places',
    kind: 'form',
    sections: [
      {
        fields: [
          num('exam.decimals.marks', 'Decimal places in internal and external marks (0 to 2)', 0, 2, 0),
          num('exam.decimals.total', 'Decimal places in total marks (0 to 2)', 0, 2, 0),
          num('exam.decimals.gradePoint', 'Decimal places in grade point (1 to 3)', 1, 3, 1),
          num('exam.decimals.gpa', 'Decimal places in GPA (1 to 3)', 1, 3, 2),
          num('exam.decimals.cgpa', 'Decimal places in CGPA (1 to 3)', 1, 3, 2),
        ],
      },
    ],
  },
  {
    id: 'processing',
    name: 'Exam processing',
    sub: 'Fast track, carry-over and dummy numbering options',
    kind: 'form',
    sections: [
      {
        fields: [
          flag('exam.fastTrack', 'Fast track examination feature'),
          num('exam.carryAttempts', 'Attempts to carry internal marks (0 turns the feature off)', 0, 20, 0),
          flag('exam.preferDummyTheory', 'Prefer dummy numbered mark entry for theory subjects'),
          flag('exam.dummyAutoShuffle', 'Dummy number auto shuffle mode'),
          num('exam.scriptsPerCover', 'Answer scripts per cover', 1, 500, null),
        ],
      },
    ],
  },
  {
    id: 'qpLetters',
    name: 'Question paper letters',
    sub: 'Duration and wording of appointment orders',
    kind: 'form',
    sections: [
      {
        fields: [
          num('exam.qpDurationHours', 'Examination duration on the appointment order (hours)', 1, 12, 3),
          text('exam.qpLetter.instructions', 'Question paper submission instructions', {
            multiline: true,
            maxLength: 1000,
            default:
              'Please send the question paper set(s) together with the scheme of valuation in a sealed cover marked CONFIDENTIAL, by hand or by registered post, on or before the expected date.',
          }),
          text('exam.qpLetter.remuneration', 'Remuneration instructions', {
            multiline: true,
            maxLength: 600,
            default: 'Remuneration will be paid at the institution\'s rates on receipt of the claim form, which is enclosed.',
          }),
        ],
      },
    ],
  },
  {
    id: 'gradeSheets',
    name: 'Grade sheets',
    sub: 'Wording on the consolidated grade sheet',
    kind: 'form',
    sections: [
      {
        fields: [text('exam.gradeSheetMedium', 'Medium of instruction on grade sheets', { default: 'English', maxLength: 40 })],
      },
    ],
  },
  {
    id: 'specialGrades',
    name: 'Special result grades',
    sub: 'Letters shown for absent, re-appear and similar results',
    kind: 'form',
    sections: [
      {
        fields: [
          text('exam.grade.absent', 'Absent in a subject', { default: 'UA', maxLength: 6 }),
          text('exam.grade.reappear', 'Re-appear in a subject', { default: 'U', maxLength: 6 }),
          text('exam.grade.withheld', 'Withheld', { default: 'WH', maxLength: 6 }),
          text('exam.grade.withdraw', 'Withdraw', { maxLength: 6 }),
        ],
      },
    ],
  },
];

export const SETTING_GROUPS: Record<SettingsScope, readonly SettingGroup[]> = {
  institution: INSTITUTION_GROUPS,
  exam: EXAM_GROUPS,
};

export const groupFields = (group: SettingGroup): SettingDef[] => group.sections.flatMap((s) => [...s.fields]);

export const findGroup = (scope: SettingsScope, id: string): SettingGroup | undefined =>
  SETTING_GROUPS[scope].find((g) => g.id === id);

/** Every setting in a scope with its default, keyed by setting key. */
export function scopeDefaults(scope: SettingsScope): Record<string, SettingValue> {
  const out: Record<string, SettingValue> = {};
  for (const group of SETTING_GROUPS[scope]) for (const f of groupFields(group)) out[f.key] = f.default;
  return out;
}

/** Zod schema for one group's values: exactly the group's keys, each checked by its type. */
export function groupSchema(group: SettingGroup) {
  const shape: Record<string, z.ZodType> = {};
  for (const def of groupFields(group)) {
    let schema: z.ZodType;
    switch (def.type) {
      case 'text':
        schema = def.pattern
          ? z.union([
              z.literal(''),
              z.string().trim().max(def.maxLength ?? 200).regex(new RegExp(def.pattern), def.patternMessage ?? 'Check the format'),
            ])
          : z.string().trim().max(def.maxLength ?? 200);
        break;
      case 'password':
        schema = z.string().max(def.maxLength ?? 100);
        break;
      case 'number': {
        const min = def.min ?? 0;
        const max = def.max ?? 1_000_000;
        const n = z
          .number({ error: 'Enter a number' })
          .int({ error: 'Use a whole number' })
          .min(min, { error: `Must be at least ${min}` })
          .max(max, { error: `Must be at most ${max}` });
        schema = def.optional ? n.nullable() : n;
        break;
      }
      case 'amount':
        schema = z
          .number({ error: 'Enter an amount' })
          .min(0, { error: 'Must not be negative' })
          .max(100_000_000, { error: 'That amount is too large' })
          .refine((v) => Math.round(v * 100) === v * 100 || Math.abs(Math.round(v * 100) / 100 - v) < 1e-9, 'Use at most 2 decimal places')
          .nullable();
        break;
      case 'boolean':
        schema = z.boolean();
        break;
      case 'select':
        schema = z.enum((def.options ?? []).map((o) => o.value) as [string, ...string[]]);
        break;
      case 'image':
        schema = z.union([
          z.literal(''),
          z
            .string()
            .max(MAX_IMAGE_DATA_URL_LENGTH, 'That picture is too large')
            .regex(IMAGE_DATA_URL_PATTERN, 'Use a PNG, JPEG or WebP picture'),
        ]);
        break;
      case 'date':
        schema = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')]);
        break;
    }
    shape[def.key] = schema.describe(def.label);
  }
  return z.object({ values: z.object(shape).strict() });
}

/* ---------- remuneration rates and exam cycles ---------- */

export type RateUnit = 'DAY' | 'PER_SCRIPT' | 'PER_BATCH' | 'PER_SCHEME' | 'PER_PAPER' | 'FIXED';

export interface RateRow {
  dutyKey: string;
  label: string;
  unit: RateUnit;
  claimHalfDay: number | null;
  claimFullDay: number | null;
  claimPerUnit: number | null;
  daHalfDay: number | null;
  daFullDay: number | null;
}

const money = z.number().min(0).max(100_000_000).nullable();

export const ratesSaveSchema = z.object({
  rates: z
    .array(
      z.object({
        dutyKey: z.string().min(1),
        claimHalfDay: money,
        claimFullDay: money,
        claimPerUnit: money,
        daHalfDay: money,
        daFullDay: money,
      }),
    )
    .max(100),
});
export type RatesSaveInput = z.infer<typeof ratesSaveSchema>;

export interface CycleRow {
  id: number;
  year: number;
  semester: 'ODD' | 'EVEN';
  term: 'END_SEMESTER' | 'SUPPLEMENTARY';
  name: string;
  isCurrent: boolean;
}

export const cycleCreateSchema = z.object({
  year: z
    .number({ error: 'Enter the year' })
    .int({ error: 'Use a whole number for the year' })
    .min(2000, { error: 'The year must be 2000 or later' })
    .max(2100, { error: 'The year must be 2100 or earlier' }),
  semester: z.enum(['ODD', 'EVEN']),
  term: z.enum(['END_SEMESTER', 'SUPPLEMENTARY']),
  name: z.string().trim().min(1, 'Enter a name for the cycle').max(60),
  makeCurrent: z.boolean(),
});
export type CycleCreateInput = z.infer<typeof cycleCreateSchema>;

/** One response carries everything a settings screen needs for its first view. */
export interface SettingsScreenResponse {
  values: Record<string, SettingValue>;
  rates?: RateRow[];
  cycles?: CycleRow[];
}
