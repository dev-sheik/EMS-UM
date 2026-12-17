import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { AccessModule } from './access/access.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ExamScheduleModule } from './exam-schedule/exam-schedule.module.js';
import { ExaminerAppointmentsModule } from './examiner-appointments/examiner-appointments.module.js';
import { InternalTestTimetableModule } from './internal-test-timetable/internal-test-timetable.module.js';
import { PracticalSchedulesModule } from './practical-schedules/practical-schedules.module.js';
import { DutyAllotmentsModule } from './duty-allotments/duty-allotments.module.js';
import { DummyNumberingModule } from './dummy-numbering/dummy-numbering.module.js';
import { ExamAttendanceModule } from './exam-attendance/exam-attendance.module.js';
import { TestAttendanceModule } from './test-attendance/test-attendance.module.js';
import { InternalMarksModule } from './internal-marks/internal-marks.module.js';
import { StudentResultsModule } from './student-results/student-results.module.js';
import { MarkEntryModule } from './mark-entry/mark-entry.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { GradeSheetModule } from './grade-sheet/grade-sheet.module.js';
import { StrengthReportModule } from './strength-report/strength-report.module.js';
import { SeatingPlansModule } from './seating-plans/seating-plans.module.js';
import { QpSettingModule } from './qp-setting/qp-setting.module.js';
import { ExamApplicationsModule } from './exam-applications/exam-applications.module.js';
import { ExamHallsModule } from './exam-halls/exam-halls.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { HolidaysModule } from './holidays/holidays.module.js';
import { LookupsModule } from './lookups/lookups.module.js';
import { InternalTestsModule } from './internal-tests/internal-tests.module.js';
import { NominalRollModule } from './nominal-roll/nominal-roll.module.js';
import { MovementsModule } from './movements/movements.module.js';
import { GradesModule } from './grades/grades.module.js';
import { HealthController } from './health/health.controller.js';
import { ProgrammesModule } from './programmes/programmes.module.js';
import { ResultsModule } from './results/results.module.js';
import { StaffModule } from './staff/staff.module.js';
import { StudentsModule } from './students/students.module.js';
import { SubjectsModule } from './subjects/subjects.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [PrismaModule, AccessModule, AuthModule, UsersModule, SettingsModule, ProgrammesModule, SubjectsModule, StaffModule, GradesModule, StudentsModule, ExamHallsModule, HolidaysModule, DocumentsModule, LookupsModule, InternalTestsModule, MovementsModule, ResultsModule, NominalRollModule, ExamScheduleModule, ExamApplicationsModule, QpSettingModule, ExaminerAppointmentsModule, InternalTestTimetableModule, PracticalSchedulesModule, DutyAllotmentsModule, DummyNumberingModule, ExamAttendanceModule, TestAttendanceModule, InternalMarksModule, StudentResultsModule, MarkEntryModule, ModerationModule, GradeSheetModule, StrengthReportModule, SeatingPlansModule],
  controllers: [HealthController],
})
export class AppModule {}
