import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [SettingsModule],
  controllers: [ModerationController],
  providers: [ModerationService],
})
export class ModerationModule {}
