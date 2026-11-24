import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  seatingSaveSchema,
  type ExamSession,
  type SavedSeatingPlan,
  type SeatingDate,
  type SeatingKind,
  type SeatingQuery,
  type SeatingSaveInput,
  type SeatingScreen,
  type SeatingSource,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SeatingPlansService } from './seating-plans.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
const kindOf = (value?: string): SeatingKind => (value === 'INTERNAL_TEST' ? 'INTERNAL_TEST' : 'END_SEMESTER');

/** Reading needs Read access; saving, locking, unlocking or deleting a plan needs Full access. */
@Controller('seating-plans')
export class SeatingPlansController {
  constructor(private readonly plans: SeatingPlansService) {}

  @Get('screen')
  @RequireAccess('seating-plans', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<SeatingScreen> {
    return this.plans.screen(positiveInt(cycleId));
  }

  @Get('dates')
  @RequireAccess('seating-plans', 'READ')
  dates(@Query('cycleId') cycleId?: string, @Query('kind') kind?: string, @Query('testId') testId?: string): Promise<SeatingDate[]> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.plans.dates(id, kindOf(kind), positiveInt(testId) ?? null);
  }

  @Get('source')
  @RequireAccess('seating-plans', 'READ')
  source(
    @Query('cycleId') cycleId?: string,
    @Query('kind') kind?: string,
    @Query('testId') testId?: string,
    @Query('date') date?: string,
    @Query('session') session?: string,
  ): Promise<SeatingSource> {
    const id = positiveInt(cycleId);
    if (id === undefined || !date || (session !== 'FORENOON' && session !== 'AFTERNOON')) throw new BadRequestException('Choose the exam cycle, date and session first.');
    const query: SeatingQuery = { cycleId: id, kind: kindOf(kind), testId: positiveInt(testId) ?? null, date, session: session as ExamSession };
    return this.plans.source(query);
  }

  @Put()
  @RequireAccess('seating-plans', 'FULL')
  save(@Body(new ZodPipe(seatingSaveSchema)) body: SeatingSaveInput, @CurrentUser() actor: AuthUser): Promise<SavedSeatingPlan> {
    return this.plans.save(body, actor.id);
  }

  @Post(':id/lock')
  @HttpCode(200)
  @RequireAccess('seating-plans', 'FULL')
  lock(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<SavedSeatingPlan> {
    return this.plans.lock(id, true, actor.id);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @RequireAccess('seating-plans', 'FULL')
  unlock(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<SavedSeatingPlan> {
    return this.plans.lock(id, false, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('seating-plans', 'FULL')
  async remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    await this.plans.remove(id, actor.id);
  }
}
