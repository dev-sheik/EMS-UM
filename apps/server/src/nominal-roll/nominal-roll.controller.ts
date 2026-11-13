import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import {
  nominalRollSaveSchema,
  type NominalRollData,
  type NominalRollFilter,
  type NominalRollSaveInput,
  type NominalRollScreen,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { NominalRollService } from './nominal-roll.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

const filterOf = (cycleId?: string, batchYear?: string, branchId?: string): NominalRollFilter => ({
  cycleId: positiveInt(cycleId) ?? null,
  batchYear: positiveInt(batchYear) ?? null,
  branchId: positiveInt(branchId) ?? null,
});

/** Reading needs Read access; generating and saving need Full access. */
@Controller('nominal-roll')
export class NominalRollController {
  constructor(private readonly rolls: NominalRollService) {}

  @Get('screen')
  @RequireAccess('nominal-roll', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollScreen> {
    return this.rolls.screen(positiveInt(cycleId), positiveInt(batchYear), positiveInt(branchId));
  }

  @Get()
  @RequireAccess('nominal-roll', 'READ')
  load(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollData> {
    return this.rolls.load(filterOf(cycleId, batchYear, branchId));
  }

  /** Builds a roll without saving it. Only a POST because it works out a lot, not because it changes anything. */
  @Post('auto')
  @HttpCode(200)
  @RequireAccess('nominal-roll', 'FULL')
  auto(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollData> {
    return this.rolls.auto(filterOf(cycleId, batchYear, branchId));
  }

  @Put()
  @RequireAccess('nominal-roll', 'FULL')
  save(@Body(new ZodPipe(nominalRollSaveSchema)) body: NominalRollSaveInput, @CurrentUser() actor: AuthUser): Promise<NominalRollData> {
    return this.rolls.save(body, actor.id);
  }
}
