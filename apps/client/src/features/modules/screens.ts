import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ModuleKey } from '@ems/shared';

/**
 * Screens that are built so far, by module key. Everything else in the catalog shows a
 * "coming soon" page. Each screen is loaded on demand, so the first page load stays small.
 */
const SCREENS: Partial<Record<ModuleKey, LazyExoticComponent<ComponentType>>> = {
  'programmes-branches': lazy(() => import('../programmes/ProgrammesPage')),
  'academic-masters': lazy(() => import('../masters/MastersPage')),
  'non-letter-grades': lazy(() => import('../grades/NonLetterGradesPage')),
  'semester-grades': lazy(() => import('../grades/SemesterGradesPage')),
  'final-classification': lazy(() => import('../grades/FinalClassificationPage')),
  'exam-halls': lazy(() => import('../halls/ExamHallsPage')),
  documents: lazy(() => import('../documents/DocumentsPage')),
  holidays: lazy(() => import('../holidays/HolidaysPage')),
  'internal-test-settings': lazy(() => import('../internal-tests/InternalTestsPage')),
  'transfer-rejoin': lazy(() => import('../movements/TransferRejoinPage')),
  'result-publication': lazy(() => import('../results/ResultPublicationPage')),
  'qp-code-assignment': lazy(() => import('../exam-schedule/QpCodesPage')),
  'exam-timetable': lazy(() => import('../exam-schedule/ExamTimetablePage')),
  'exam-application-forms': lazy(() => import('../exam-applications/ExamApplicationsPage')),
  'qp-setting-receipts': lazy(() => import('../qp-setting/QpSettingPage')),
  'examiner-appointments': lazy(() => import('../examiner-appointments/ExaminerAppointmentsPage')),
  'internal-test-timetable': lazy(() => import('../internal-test-timetable/InternalTestTimetablePage')),
  'practical-schedules': lazy(() => import('../practical-schedules/PracticalSchedulesPage')),
  'duty-allotments': lazy(() => import('../duty-allotments/DutyAllotmentsPage')),
  'dummy-numbering': lazy(() => import('../dummy-numbering/DummyNumberingPage')),
  'end-semester-attendance': lazy(() => import('../exam-attendance/ExamAttendancePage')),
  'internal-test-attendance': lazy(() => import('../test-attendance/TestAttendancePage')),
  'internal-marks-processing': lazy(() => import('../internal-marks/InternalMarksPage')),
  'individual-mark-entry': lazy(() => import('../student-results/IndividualMarkEntryPage')),
  'mark-entry': lazy(() => import('../mark-entry/MarkEntryPage')),
  moderation: lazy(() => import('../moderation/ModerationPage')),
  'consolidated-grade-sheet': lazy(() => import('../grade-sheet/GradeSheetPage')),
  'student-strength-abstract': lazy(() => import('../strength-report/StrengthReportPage')),
  'seating-plans': lazy(() => import('../seating/SeatingPlansPage')),
  'nominal-roll': lazy(() => import('../nominal-roll/NominalRollPage')),
  students: lazy(() => import('../students/StudentsPage')),
  staff: lazy(() => import('../staff/StaffPage')),
  subjects: lazy(() => import('../subjects/SubjectsPage')),
  'user-privileges': lazy(() => import('../users/UsersPage')),
  'institution-settings': lazy(() => import('../settings/InstitutionSettingsPage')),
  'exam-settings': lazy(() => import('../settings/ExamSettingsPage')),
};

export const getScreen = (key: ModuleKey) => SCREENS[key];
export const isBuilt = (key: ModuleKey) => key in SCREENS;
