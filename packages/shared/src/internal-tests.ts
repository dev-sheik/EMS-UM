import { z } from 'zod';

/** The kinds of paper an internal test is configured for. */
export const TEST_PAPER_KINDS = [
  { key: 'theory', label: 'Theory' },
  { key: 'practical', label: 'Practical' },
  { key: 'project', label: 'Project' },
] as const;
export type TestPaperKind = (typeof TEST_PAPER_KINDS)[number]['key'];

export interface InternalTestFields {
  code: string;
  name: string;
  hasMark: boolean;
  hasTqa: boolean;
  hasAttendance: boolean;
  theoryTestMax: number | null;
  theoryTqaMax: number | null;
  theoryHoursMark: number | null;
  practicalTestMax: number | null;
  practicalTqaMax: number | null;
  practicalHoursMark: number | null;
  projectTestMax: number | null;
  projectTqaMax: number | null;
  projectHoursMark: number | null;
  /** yyyy-mm-dd, or empty */
  attendanceClosureDate: string;
  attendancePrescribedHours: number | null;
  generalCode: string;
  generalName: string;
}

export function emptyInternalTest(): InternalTestFields {
  return {
    code: '',
    name: '',
    hasMark: true,
    hasTqa: false,
    hasAttendance: false,
    theoryTestMax: null,
    theoryTqaMax: null,
    theoryHoursMark: null,
    practicalTestMax: null,
    practicalTqaMax: null,
    practicalHoursMark: null,
    projectTestMax: null,
    projectTqaMax: null,
    projectHoursMark: null,
    attendanceClosureDate: '',
    attendancePrescribedHours: null,
    generalCode: '',
    generalName: '',
  };
}

const marks = (label: string) =>
  z
    .number({ error: `Enter ${label} as a number` })
    .int({ error: `${label} must be a whole number` })
    .min(0, { error: `${label} cannot be negative` })
    .max(1000, { error: `${label} cannot be more than 1000` })
    .nullable();

export const internalTestFieldsSchema = z.object({
  code: z.string().trim().min(1, { error: 'Enter the test code' }).max(20, { error: 'The code can be up to 20 characters' }),
  name: z.string().trim().min(1, { error: 'Enter the test name' }).max(80, { error: 'The name can be up to 80 characters' }),
  hasMark: z.boolean(),
  hasTqa: z.boolean(),
  hasAttendance: z.boolean(),
  theoryTestMax: marks('The theory test mark'),
  theoryTqaMax: marks('The theory TQA mark'),
  theoryHoursMark: marks('The theory hours / mark'),
  practicalTestMax: marks('The practical test mark'),
  practicalTqaMax: marks('The practical TQA mark'),
  practicalHoursMark: marks('The practical hours / mark'),
  projectTestMax: marks('The project test mark'),
  projectTqaMax: marks('The project TQA mark'),
  projectHoursMark: marks('The project hours / mark'),
  attendanceClosureDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Enter the closure date as a date' })]),
  attendancePrescribedHours: marks('The prescribed hours'),
  generalCode: z.string().trim().max(20, { error: 'The general code can be up to 20 characters' }),
  generalName: z.string().trim().max(80, { error: 'The general name can be up to 80 characters' }),
});

export const internalTestCreateSchema = internalTestFieldsSchema.safeExtend({
  levelId: z.number({ error: 'Choose the programme category' }).int().positive(),
});
export type InternalTestCreateInput = z.infer<typeof internalTestCreateSchema>;

/** The programme category (level) of a test does not change by editing. */
export const internalTestUpdateSchema = internalTestFieldsSchema;
export type InternalTestUpdateInput = z.infer<typeof internalTestUpdateSchema>;

export interface InternalTestRecord extends InternalTestFields {
  id: number;
  levelId: number;
  updatedAt: string;
}

export interface LevelOption {
  id: number;
  name: string;
}

/** Everything the screen needs, in one response: the categories and every test. */
export interface InternalTestsScreen {
  levels: LevelOption[];
  tests: InternalTestRecord[];
}
