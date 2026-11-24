import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NominalRollController } from './nominal-roll.controller.js';
import { NominalRollExportService } from './nominal-roll-export.service.js';
import { NominalRollImportService } from './nominal-roll-import.service.js';
import { NominalRollService } from './nominal-roll.service.js';
import { StudentSubjectsController } from './student-subjects.controller.js';
import { StudentSubjectsService } from './student-subjects.service.js';

@Module({
  imports: [LookupsModule, SettingsModule],
  controllers: [NominalRollController, StudentSubjectsController],
  providers: [NominalRollService, NominalRollExportService, NominalRollImportService, StudentSubjectsService],
  exports: [NominalRollService, StudentSubjectsService],
})
export class NominalRollModule {}
