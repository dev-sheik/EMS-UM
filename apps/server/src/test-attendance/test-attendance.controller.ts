import { BadRequestException, Body, Controller, Get, Header, Put, Query, StreamableFile } from '@nestjs/common';
import {
  testAttendanceSaveSchema,
  type DummySetup,
  type TestAttendanceData,
  type TestAttendanceSaveInput,
  type TestAttendanceScreen,
  type TestAttendanceStudents,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { TestAttendanceService } from './test-attendance.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; saving attendance needs Full access. */
@Controller('test-attendance')
export class TestAttendanceController {
  constructor(private readonly attendance: TestAttendanceService) {}

  @Get('screen')
  @RequireAccess('internal-test-attendance', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string): Promise<TestAttendanceScreen> {
    return this.attendance.screen(positiveInt(cycleId), positiveInt(testId));
  }

  @Get('students')
  @RequireAccess('internal-test-attendance', 'READ')
  students(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('subjectId') subjectId?: string): Promise<TestAttendanceStudents> {
    const [c, t, s] = [positiveInt(cycleId), positiveInt(testId), positiveInt(subjectId)];
    if (c === undefined || t === undefined || s === undefined) throw new BadRequestException('Choose the exam cycle, test and subject first.');
    return this.attendance.students(c, t, s);
  }

  /** The institution header and exam name that the printed report carries. */
  @Get('setup')
  @RequireAccess('internal-test-attendance', 'READ')
  setup(@Query('cycleId') cycleId?: string): Promise<DummySetup> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.attendance.setup(id);
  }

  @Get('export')
  @RequireAccess('internal-test-attendance', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="test-attendance.xlsx"')
  async export(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string, @Query('subjectId') subjectId?: string, @Query('hallId') hallId?: string): Promise<StreamableFile> {
    const [c, t, s] = [positiveInt(cycleId), positiveInt(testId), positiveInt(subjectId)];
    if (c === undefined || t === undefined || s === undefined) throw new BadRequestException('Choose the exam cycle, test and subject first.');
    return new StreamableFile(await this.attendance.export(c, t, s, positiveInt(hallId) ?? null));
  }

  @Get()
  @RequireAccess('internal-test-attendance', 'READ')
  data(@Query('cycleId') cycleId?: string, @Query('testId') testId?: string): Promise<TestAttendanceData> {
    return this.attendance.data(positiveInt(cycleId) ?? null, positiveInt(testId) ?? null);
  }

  @Put()
  @RequireAccess('internal-test-attendance', 'FULL')
  save(@Body(new ZodPipe(testAttendanceSaveSchema)) body: TestAttendanceSaveInput, @CurrentUser() actor: AuthUser): Promise<TestAttendanceData> {
    return this.attendance.save(body, actor.id);
  }
}
