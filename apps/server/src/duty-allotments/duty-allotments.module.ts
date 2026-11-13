import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { DutyAllotmentsController } from './duty-allotments.controller.js';
import { DutyAllotmentsService } from './duty-allotments.service.js';

@Module({
  imports: [ExamApplicationsModule],
  controllers: [DutyAllotmentsController],
  providers: [DutyAllotmentsService],
})
export class DutyAllotmentsModule {}
