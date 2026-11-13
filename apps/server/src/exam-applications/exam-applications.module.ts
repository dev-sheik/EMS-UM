import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ExamApplicationsController } from './exam-applications.controller.js';
import { ExamApplicationsService } from './exam-applications.service.js';

@Module({
  imports: [AccessModule, LookupsModule, SettingsModule],
  controllers: [ExamApplicationsController],
  providers: [ExamApplicationsService],
  exports: [ExamApplicationsService],
})
export class ExamApplicationsModule {}
