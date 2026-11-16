import { Module } from '@nestjs/common';
import { ExamApplicationsModule } from '../exam-applications/exam-applications.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { DummyNumberingController } from './dummy-numbering.controller.js';
import { DummyNumberingService } from './dummy-numbering.service.js';

@Module({
  imports: [SettingsModule, ExamApplicationsModule],
  controllers: [DummyNumberingController],
  providers: [DummyNumberingService],
})
export class DummyNumberingModule {}
