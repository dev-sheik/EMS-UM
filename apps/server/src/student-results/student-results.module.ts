import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { StudentResultsController } from './student-results.controller.js';
import { StudentResultsService } from './student-results.service.js';

@Module({
  imports: [SettingsModule],
  controllers: [StudentResultsController],
  providers: [StudentResultsService],
  exports: [StudentResultsService],
})
export class StudentResultsModule {}
