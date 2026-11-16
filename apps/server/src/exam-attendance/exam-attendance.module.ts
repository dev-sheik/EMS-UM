import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { ExamAttendanceController } from './exam-attendance.controller.js';
import { ExamAttendanceService } from './exam-attendance.service.js';

@Module({
  imports: [ExamApplicationsModule],
  controllers: [ExamAttendanceController],
  providers: [ExamAttendanceService],
})
export class ExamAttendanceModule {}
