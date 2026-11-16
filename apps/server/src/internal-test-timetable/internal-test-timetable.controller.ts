import { BadRequestException, Body, Controller, Delete, Get, Header, Put, Query, StreamableFile } from '@nestjs/common';
import { testTimetableSaveSchema, type TestTimetableData, type TestTimetableSaveInput, type TestTimetableScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { InternalTestTimetableService } from './internal-test-timetable.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; saving or clearing dates needs Full access. */
@Controller('internal-test-timetable')
export class InternalTestTimetableController {
  constructor(private readonly timetable: InternalTestTimetableService) {}

  @Get('screen')
  @RequireAccess('internal-test-timetable', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('batchYear') batchYear?: string): Promise<TestTimetableScreen> {
    return this.timetable.screen(positiveInt(cycleId), positiveInt(testId), positiveInt(batchYear));
  }

  /** Declared before the plain GET so that "export" is not read as a filter. */
  @Get('export')
  @RequireAccess('internal-test-timetable', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="internal-test-timetable.xlsx"')
  async export(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('batchYear') batchYear?: string): Promise<StreamableFile> {
    const [c, t, b] = [positiveInt(cycleId), positiveInt(testId), positiveInt(batchYear)];
    if (c === undefined || t === undefined || b === undefined) throw new BadRequestException('Choose the exam cycle, test and batch first.');
    return new StreamableFile(await this.timetable.export(c, t, b));
  }

  @Get()
  @RequireAccess('internal-test-timetable', 'READ')
  data(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('batchYear') batchYear?: string): Promise<TestTimetableData> {
    return this.timetable.data(positiveInt(cycleId) ?? null, positiveInt(testId) ?? null, positiveInt(batchYear) ?? null);
  }

  @Put()
  @RequireAccess('internal-test-timetable', 'FULL')
  save(
    @Body(new ZodPipe(testTimetableSaveSchema)) body: TestTimetableSaveInput,
    @CurrentUser() actor: AuthUser,
    @Query('batchYear') batchYear?: string,
  ): Promise<TestTimetableData> {
    return this.timetable.save(body, positiveInt(batchYear) ?? null, actor.id);
  }

  /** Clears the dates and sessions of the papers shown for the cycle, test and batch. */
  @Delete()
  @RequireAccess('internal-test-timetable', 'FULL')
  clear(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('batchYear') batchYear?: string): Promise<TestTimetableData> {
    const [c, t, b] = [positiveInt(cycleId), positiveInt(testId), positiveInt(batchYear)];
    if (c === undefined || t === undefined || b === undefined) throw new BadRequestException('Choose the exam cycle, test and batch first.');
    return this.timetable.clear(c, t, b, actor.id);
  }
}
