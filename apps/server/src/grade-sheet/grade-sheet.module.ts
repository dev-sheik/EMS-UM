import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { GradeSheetController } from './grade-sheet.controller.js';
import { GradeSheetService } from './grade-sheet.service.js';

@Module({
  imports: [ExamApplicationsModule, LookupsModule, SettingsModule],
  controllers: [GradeSheetController],
  providers: [GradeSheetService],
})
export class GradeSheetModule {}
