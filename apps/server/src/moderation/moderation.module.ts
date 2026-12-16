import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [SettingsModule, LookupsModule],
  controllers: [ModerationController],
  providers: [ModerationService],
})
export class ModerationModule {}
