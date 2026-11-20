import { BadRequestException, Body, Controller, Get, Header, Post, Put, Query, StreamableFile } from '@nestjs/common';
import {
  scheduleGenerateSchema,
  scheduleSaveSchema,
  scheduleStartsSchema,
  type ScheduleData,
  type ScheduleGenerateInput,
  type ScheduleGenerateResult,
  type ScheduleStartsInput,
  type ScheduleFilter,
  type ScheduleKindFilter,
  type ScheduleSaveInput,
  type ScheduleRegistrations,
  type ScheduleScreen,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ExamScheduleExportService } from './exam-schedule-export.service.js';
import { ExamScheduleService } from './exam-schedule.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Question Paper Code Assignment: reading needs Read access; saving codes needs Full access. */
@Controller('qp-codes')
export class QpCodesController {
  constructor(private readonly schedule: ExamScheduleService) {}

  @Get('screen')
  @RequireAccess('qp-code-assignment', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<ScheduleScreen> {
    return this.schedule.screen(positiveInt(cycleId));
  }

  @Get()
  @RequireAccess('qp-code-assignment', 'READ')
  rows(@Query('cycleId') cycleId?: string): Promise<ScheduleData> {
    return this.schedule.data(positiveInt(cycleId) ?? null);
  }

  /** Saves question paper codes only; any date and session already set are left as they are. */
  @Put()
  @RequireAccess('qp-code-assignment', 'FULL')
  save(@Body(new ZodPipe(scheduleSaveSchema)) body: ScheduleSaveInput, @CurrentUser() actor: AuthUser): Promise<ScheduleData> {
    return this.schedule.save(body, 'codes', actor.id);
  }
}

/** Exam Timetable: reading needs Read access; saving needs Full access. */
@Controller('exam-timetable')
export class ExamTimetableController {
  constructor(
    private readonly schedule: ExamScheduleService,
    private readonly exporter: ExamScheduleExportService,
  ) {}

  @Get('screen')
  @RequireAccess('exam-timetable', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<ScheduleScreen> {
    return this.schedule.screen(positiveInt(cycleId));
  }

  /** The timetable as an Excel workbook. Declared before the plain GET so that "export" is not read as a filter. */
  @Get('export')
  @RequireAccess('exam-timetable', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="exam-timetable.xlsx"')
  async export(
    @Query('cycleId') cycleId?: string,
    @Query('branchId') branchId?: string,
    @Query('batchYear') batchYear?: string,
    @Query('kind') kind?: string,
  ): Promise<StreamableFile> {
    const cycle = positiveInt(cycleId);
    if (cycle === undefined) throw new BadRequestException('Choose the exam cycle first.');
    const filter: ScheduleFilter = {
      branchId: positiveInt(branchId) ?? null,
      batchYear: positiveInt(batchYear) ?? null,
      kind: (['REGULAR', 'ARREAR'].includes(kind ?? '') ? kind : 'BOTH') as ScheduleKindFilter,
      registration: 'BOTH',
    };
    return new StreamableFile(await this.exporter.build(cycle, filter));
  }

  @Get()
  @RequireAccess('exam-timetable', 'READ')
  rows(@Query('cycleId') cycleId?: string): Promise<ScheduleData> {
    return this.schedule.data(positiveInt(cycleId) ?? null);
  }

  /** Every student of the cycle and the papers each writes, for the clash check. */
  @Get('students')
  @RequireAccess('exam-timetable', 'READ')
  students(@Query('cycleId') cycleId?: string): Promise<ScheduleRegistrations> {
    const cycle = positiveInt(cycleId);
    if (cycle === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.schedule.registrations(cycle);
  }

  /** Sets the date each branch's examinations of a cycle start. */
  @Put('starts')
  @RequireAccess('exam-timetable', 'FULL')
  starts(@Body(new ZodPipe(scheduleStartsSchema)) body: ScheduleStartsInput, @CurrentUser() actor: AuthUser): Promise<ScheduleData> {
    return this.schedule.saveStarts(body, actor.id);
  }

  /** Works out dates and sessions for the papers in scope. Nothing is saved; the screen shows the result for review. */
  @Post('generate')
  @RequireAccess('exam-timetable', 'FULL')
  generate(@Body(new ZodPipe(scheduleGenerateSchema)) body: ScheduleGenerateInput): Promise<ScheduleGenerateResult> {
    return this.schedule.generate(body);
  }

  /** Saves question paper codes, exam dates and sessions. */
  @Put()
  @RequireAccess('exam-timetable', 'FULL')
  save(@Body(new ZodPipe(scheduleSaveSchema)) body: ScheduleSaveInput, @CurrentUser() actor: AuthUser): Promise<ScheduleData> {
    return this.schedule.save(body, 'all', actor.id);
  }
}
