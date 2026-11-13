import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { InternalMarksController } from './internal-marks.controller.js';
import { InternalMarksService } from './internal-marks.service.js';

@Module({
  imports: [LookupsModule, SettingsModule],
  controllers: [InternalMarksController],
  providers: [InternalMarksService],
})
export class InternalMarksModule {}
