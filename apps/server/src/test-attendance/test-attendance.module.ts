import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { InternalTestsModule } from '../internal-tests/internal-tests.module.js';
import { SeatingPlansModule } from '../seating-plans/seating-plans.module.js';
import { TestAttendanceController } from './test-attendance.controller.js';
import { TestAttendanceService } from './test-attendance.service.js';

@Module({
  imports: [InternalTestsModule, ExamApplicationsModule, SeatingPlansModule],
  controllers: [TestAttendanceController],
  providers: [TestAttendanceService],
})
export class TestAttendanceModule {}
