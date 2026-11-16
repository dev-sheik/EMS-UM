import { BadRequestException, Body, Controller, Delete, Get, Header, Param, ParseIntPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { practicalScheduleSchema, type PracticalCoverSetup, type PracticalData, type PracticalScheduleInput, type PracticalScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { PracticalSchedulesService } from './practical-schedules.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; making, changing or removing sittings needs Full access. */
@Controller('practical-schedules')
export class PracticalSchedulesController {
  constructor(private readonly practical: PracticalSchedulesService) {}

  @Get('screen')
  @RequireAccess('practical-schedules', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<PracticalScreen> {
    return this.practical.screen(positiveInt(cycleId));
  }

  @Get('export')
  @RequireAccess('practical-schedules', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="practical-schedules.xlsx"')
  async export(@Query('cycleId') cycleId?: string): Promise<StreamableFile> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return new StreamableFile(await this.practical.export(id));
  }

  /** The institution header and exam name that the cover sheets print. */
  @Get('cover')
  @RequireAccess('practical-schedules', 'READ')
  cover(@Query('cycleId') cycleId?: string): Promise<PracticalCoverSetup> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.practical.coverSetup(id);
  }

  /** How many students a section and register number range hold. */
  @Get('count')
  @RequireAccess('practical-schedules', 'READ')
  async count(
    @Query('cycleId') cycleId?: string,
    @Query('subjectId') subjectId?: string,
    @Query('batchYear') batchYear?: string,
    @Query('section') section = '',
    @Query('regFrom') regFrom = '',
    @Query('regTo') regTo = '',
  ): Promise<{ strength: number }> {
    const [c, s, b] = [positiveInt(cycleId), positiveInt(subjectId), positiveInt(batchYear)];
    if (c === undefined || s === undefined || b === undefined) throw new BadRequestException('Choose the exam cycle, course and batch first.');
    return { strength: await this.practical.count({ cycleId: c, subjectId: s, batchYear: b, section, regFrom, regTo }) };
  }

  @Get()
  @RequireAccess('practical-schedules', 'READ')
  data(@Query('cycleId') cycleId?: string): Promise<PracticalData> {
    return this.practical.data(positiveInt(cycleId) ?? null);
  }

  @Post()
  @RequireAccess('practical-schedules', 'FULL')
  create(@Body(new ZodPipe(practicalScheduleSchema)) body: PracticalScheduleInput, @CurrentUser() actor: AuthUser): Promise<PracticalData> {
    return this.practical.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('practical-schedules', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(practicalScheduleSchema)) body: PracticalScheduleInput, @CurrentUser() actor: AuthUser): Promise<PracticalData> {
    return this.practical.update(id, body, actor.id);
  }

  @Delete(':id')
  @RequireAccess('practical-schedules', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<PracticalData> {
    return this.practical.remove(id, actor.id);
  }
}
