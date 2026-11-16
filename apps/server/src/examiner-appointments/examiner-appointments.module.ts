import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ExaminerAppointmentsController } from './examiner-appointments.controller.js';
import { ExaminerAppointmentsService } from './examiner-appointments.service.js';

@Module({
  imports: [AccessModule, LookupsModule, SettingsModule, ExamApplicationsModule],
  controllers: [ExaminerAppointmentsController],
  providers: [ExaminerAppointmentsService],
})
export class ExaminerAppointmentsModule {}
