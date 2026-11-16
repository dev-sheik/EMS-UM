import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { currentExamSchema, type CurrentExam, type SettingsScreenResponse, type SettingValue } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SettingsService } from './settings.service.js';

@Controller('settings/exam')
@RequireAccess('exam-settings')
export class ExamSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** First view: every group's values plus the current exam, in one call. */
  @Get()
  screen(): Promise<SettingsScreenResponse> {
    return this.settings.screen('exam');
  }

  @Put('groups/:groupId')
  async saveGroup(
    @Param('groupId') groupId: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ values: Record<string, SettingValue> }> {
    return { values: await this.settings.saveGroup('exam', groupId, body, actor.id) };
  }

  /** Sets the current exam; the matching exam cycle is created or reused behind the scenes. */
  @Put('current-exam')
  async saveCurrentExam(
    @Body(new ZodPipe(currentExamSchema)) body: CurrentExam,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ currentExam: CurrentExam }> {
    return { currentExam: await this.settings.saveCurrentExam(body, actor.id) };
  }
}
