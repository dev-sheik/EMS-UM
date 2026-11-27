import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { MarkEntryController } from './mark-entry.controller.js';
import { MarkEntryService } from './mark-entry.service.js';

@Module({
  imports: [LookupsModule, SettingsModule],
  controllers: [MarkEntryController],
  providers: [MarkEntryService],
})
export class MarkEntryModule {}
