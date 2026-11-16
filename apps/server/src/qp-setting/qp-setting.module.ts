import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { QpSettingController } from './qp-setting.controller.js';
import { QpSettingService } from './qp-setting.service.js';

@Module({
  imports: [AccessModule, LookupsModule, SettingsModule, ExamApplicationsModule],
  controllers: [QpSettingController],
  providers: [QpSettingService],
})
export class QpSettingModule {}
