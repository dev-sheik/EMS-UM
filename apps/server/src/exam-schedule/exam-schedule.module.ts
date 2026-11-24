import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ExamScheduleExportService } from './exam-schedule-export.service.js';
import { ExamTimetableController, QpCodesController } from './exam-schedule.controllers.js';
import { ExamScheduleService } from './exam-schedule.service.js';

@Module({
  imports: [LookupsModule, SettingsModule],
  controllers: [QpCodesController, ExamTimetableController],
  providers: [ExamScheduleService, ExamScheduleExportService],
  exports: [ExamScheduleService],
})
export class ExamScheduleModule {}
