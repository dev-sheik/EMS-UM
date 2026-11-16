import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { PracticalSchedulesController } from './practical-schedules.controller.js';
import { PracticalSchedulesService } from './practical-schedules.service.js';

@Module({
  imports: [LookupsModule, ExamApplicationsModule],
  controllers: [PracticalSchedulesController],
  providers: [PracticalSchedulesService],
})
export class PracticalSchedulesModule {}
