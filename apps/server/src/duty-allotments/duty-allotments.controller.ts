import { BadRequestException, Body, Controller, Delete, Get, Header, Param, ParseIntPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import {
  dutyAllotmentSchema,
  dutyBulkSchema,
  type DutyAllotmentInput,
  type DutyBulkInput,
  type DutyData,
  type DutyHallHint,
  type DutyScreen,
  type DutySetup,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DutyAllotmentsService } from './duty-allotments.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; making, changing or deleting duties needs Full access. */
@Controller('duty-allotments')
export class DutyAllotmentsController {
  constructor(private readonly duties: DutyAllotmentsService) {}

  @Get('screen')
  @RequireAccess('duty-allotments', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<DutyScreen> {
    return this.duties.screen(positiveInt(cycleId));
  }

  @Get('export')
  @RequireAccess('duty-allotments', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="exam-duties.xlsx"')
  async export(@Query('cycleId') cycleId?: string): Promise<StreamableFile> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return new StreamableFile(await this.duties.export(id));
  }

  /** The institution header and exam name that the claim sheets print. */
  @Get('setup')
  @RequireAccess('duty-allotments', 'READ')
  setup(@Query('cycleId') cycleId?: string): Promise<DutySetup> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.duties.setup(id);
  }

  /** Halls with a seating plan on a date and session, for choosing the hall of a duty. */
  @Get('halls')
  @RequireAccess('duty-allotments', 'READ')
  halls(@Query('cycleId') cycleId?: string, @Query('date') date?: string, @Query('session') session?: string): Promise<DutyHallHint[]> {
    const id = positiveInt(cycleId);
    if (id === undefined || !date || (session !== 'FORENOON' && session !== 'AFTERNOON')) throw new BadRequestException('Choose the exam cycle, date and session first.');
    return this.duties.hallHints(id, date, session);
  }

  @Get()
  @RequireAccess('duty-allotments', 'READ')
  data(@Query('cycleId') cycleId?: string): Promise<DutyData> {
    return this.duties.data(positiveInt(cycleId) ?? null);
  }

  @Post()
  @RequireAccess('duty-allotments', 'FULL')
  create(@Body(new ZodPipe(dutyAllotmentSchema)) body: DutyAllotmentInput, @CurrentUser() actor: AuthUser): Promise<DutyData> {
    return this.duties.create(body, actor.id);
  }

  @Post('range')
  @RequireAccess('duty-allotments', 'FULL')
  range(@Body(new ZodPipe(dutyBulkSchema)) body: DutyBulkInput, @CurrentUser() actor: AuthUser) {
    return this.duties.bulk(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('duty-allotments', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(dutyAllotmentSchema)) body: DutyAllotmentInput, @CurrentUser() actor: AuthUser): Promise<DutyData> {
    return this.duties.update(id, body, actor.id);
  }

  @Delete(':id')
  @RequireAccess('duty-allotments', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<DutyData> {
    return this.duties.remove(id, actor.id);
  }
}
