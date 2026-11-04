import { Module } from '@nestjs/common';
import { ExamSettingsController } from './exam-settings.controller.js';
import { InstitutionSettingsController } from './institution-settings.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  controllers: [InstitutionSettingsController, ExamSettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
