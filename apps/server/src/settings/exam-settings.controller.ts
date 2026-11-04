import { Body, Controller, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import {
  cycleCreateSchema,
  type CycleCreateInput,
  type CycleRow,
  type SettingsScreenResponse,
  type SettingValue,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SettingsService } from './settings.service.js';

@Controller('settings/exam')
@RequireAccess('exam-settings')
export class ExamSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** First view: every group's values plus the exam cycles, in one call. */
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

  @Post('cycles')
  async createCycle(
    @Body(new ZodPipe(cycleCreateSchema)) body: CycleCreateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ cycles: CycleRow[] }> {
    return { cycles: await this.settings.createCycle(body, actor.id) };
  }

  @Post('cycles/:id/current')
  async setCurrent(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ cycles: CycleRow[] }> {
    return { cycles: await this.settings.setCurrentCycle(id, actor.id) };
  }
}
