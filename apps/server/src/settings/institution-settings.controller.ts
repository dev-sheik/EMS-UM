import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import {
  ratesSaveSchema,
  type RateRow,
  type RatesSaveInput,
  type SettingsScreenResponse,
  type SettingValue,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SettingsService } from './settings.service.js';

@Controller('settings/institution')
@RequireAccess('institution-settings')
export class InstitutionSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** First view: every group's values plus the remuneration rates, in one call. */
  @Get()
  screen(): Promise<SettingsScreenResponse> {
    return this.settings.screen('institution');
  }

  @Put('groups/:groupId')
  async saveGroup(
    @Param('groupId') groupId: string,
    @Body() body: unknown,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ values: Record<string, SettingValue> }> {
    return { values: await this.settings.saveGroup('institution', groupId, body, actor.id) };
  }

  @Put('rates')
  async saveRates(
    @Body(new ZodPipe(ratesSaveSchema)) body: RatesSaveInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<{ rates: RateRow[] }> {
    return { rates: await this.settings.saveRates(body, actor.id) };
  }
}
