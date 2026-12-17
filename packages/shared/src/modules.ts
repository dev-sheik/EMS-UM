import type { ModuleType } from './access.js';

export interface ModuleDef {
  key: string;
  code: string;
  name: string;
  type: ModuleType;
  /** False for modules that are a permission only, with no menu entry. */
  showInNav?: boolean;
}

export interface MenuDef {
  key: string;
  name: string;
  modules: readonly ModuleDef[];
}

/**
 * Menu and module catalog: the source of truth for navigation and access control.
 * The database is seeded from it, so guards and the privilege screens always agree.
 * Order here is the display order.
 */
export const MENUS = [
  {
    key: 'setup',
    name: 'Setup',
    modules: [
      { key: 'programmes-branches', code: 'SU-01', name: 'Programmes & Branches', type: 'LEVELED' },
      { key: 'subjects', code: 'SU-02', name: 'Subjects', type: 'LEVELED' },
      { key: 'students', code: 'SU-03', name: 'Students', type: 'LEVELED' },
      { key: 'non-letter-grades', code: 'SU-04', name: 'Non-Letter Grade Classes', type: 'LEVELED' },
      { key: 'semester-grades', code: 'SU-05', name: 'Semester Grade Scheme', type: 'LEVELED' },
      { key: 'final-classification', code: 'SU-06', name: 'Final Classification Scheme', type: 'LEVELED' },
      { key: 'staff', code: 'SU-07', name: 'Staff', type: 'LEVELED' },
      { key: 'transfer-rejoin', code: 'SU-09', name: 'Transfer and Rejoin Handling', type: 'LEVELED' },
      { key: 'exam-halls', code: 'SU-10', name: 'Exam Halls', type: 'LEVELED' },
      { key: 'holidays', code: 'SU-11', name: 'Holidays', type: 'LEVELED' },
      { key: 'institution-settings', code: 'SU-12', name: 'Institution Settings', type: 'TOGGLE' },
      { key: 'exam-settings', code: 'SU-13', name: 'Exam Settings', type: 'TOGGLE' },
      { key: 'result-publication', code: 'SU-14', name: 'Result Publication', type: 'TOGGLE' },
      { key: 'internal-test-settings', code: 'SU-15', name: 'Internal Test Settings', type: 'LEVELED' },
      { key: 'user-privileges', code: 'SU-16', name: 'User Privileges', type: 'TOGGLE' },
      { key: 'academic-masters', code: 'SU-17', name: 'Entity Setting', type: 'LEVELED' },
      { key: 'documents', code: 'SU-18', name: 'Documents', type: 'LEVELED' },
    ],
  },
  {
    key: 'exam-preparation',
    name: 'Exam Preparation',
    modules: [
      { key: 'nominal-roll', code: 'EP-01', name: 'Nominal Roll', type: 'LEVELED' },
      { key: 'exam-application-forms', code: 'EP-03', name: 'Exam Application Forms', type: 'LEVELED' },
      { key: 'qp-code-assignment', code: 'EP-04', name: 'Question Paper Code Assignment', type: 'LEVELED' },
      { key: 'qp-setting-receipts', code: 'EP-05', name: 'Question Paper Setting and Receipts', type: 'LEVELED' },
      { key: 'examiner-appointments', code: 'EP-06', name: 'Examiner Appointments', type: 'LEVELED' },
      { key: 'exam-timetable', code: 'EP-07', name: 'Exam Timetable', type: 'LEVELED' },
      { key: 'internal-test-timetable', code: 'EP-08', name: 'Internal Test Timetable', type: 'LEVELED' },
      { key: 'seating-plans', code: 'EP-09', name: 'Seating Plans and Reports', type: 'LEVELED' },
      { key: 'practical-schedules', code: 'EP-10', name: 'Practical Exam Schedules', type: 'LEVELED' },
      { key: 'duty-allotments', code: 'EP-11', name: 'Duty Allotments and Claims', type: 'LEVELED' },
      { key: 'internal-test-attendance', code: 'EP-12', name: 'Internal Test Attendance', type: 'LEVELED' },
      { key: 'end-semester-attendance', code: 'EP-13', name: 'End Semester Attendance', type: 'LEVELED' },
      { key: 'dummy-numbering', code: 'EP-14', name: 'Dummy Numbering', type: 'TOGGLE' },
      { key: 'internal-marks-processing', code: 'EP-15', name: 'Internal Marks Processing', type: 'LEVELED' },
    ],
  },
  {
    key: 'results',
    name: 'Results',
    modules: [
      { key: 'mark-entry', code: 'RS-04', name: 'Mark Entry', type: 'LEVELED' },
      { key: 'moderation', code: 'RS-01', name: 'Moderation', type: 'LEVELED' },
      { key: 'individual-mark-entry', code: 'RS-02', name: 'Individual Mark Entry', type: 'LEVELED' },
      { key: 'consolidated-grade-sheet', code: 'RS-03', name: 'Consolidated Grade Sheet (UG)', type: 'LEVELED' },
    ],
  },
  {
    key: 'reports',
    name: 'Reports',
    modules: [
      { key: 'student-strength-abstract', code: 'RP-01', name: 'Student Strength Abstract', type: 'LEVELED' },
    ],
  },
  {
    key: 'internal-staff',
    name: 'Internal Staff',
    modules: [
      { key: 'faculty-workspace', code: 'IS-01', name: 'Faculty Dashboard, Attendance and Marks', type: 'LEVELED' },
    ],
  },
] as const satisfies readonly MenuDef[];

type AnyModule = (typeof MENUS)[number]['modules'][number];

export type ModuleKey = AnyModule['key'];
export type ToggleModuleKey = Extract<AnyModule, { type: 'TOGGLE' }>['key'];
export type LeveledModuleKey = Extract<AnyModule, { type: 'LEVELED' }>['key'];
export type MenuKey = (typeof MENUS)[number]['key'];

export interface CatalogModule extends ModuleDef {
  key: ModuleKey;
  menuKey: MenuKey;
  /** Client route for the module's screen. */
  route: string;
}

/** Flat list of every module, in display order. */
export const ALL_MODULES: readonly CatalogModule[] = MENUS.flatMap((menu) =>
  (menu.modules as readonly ModuleDef[]).map((m) => ({
    ...m,
    key: m.key as ModuleKey,
    menuKey: menu.key,
    route: `/${menu.key}/${m.key}`,
  })),
);

export const MODULE_BY_KEY: ReadonlyMap<string, CatalogModule> = new Map(
  ALL_MODULES.map((m) => [m.key, m]),
);
