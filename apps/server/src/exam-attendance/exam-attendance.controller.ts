import { BadRequestException, Body, Controller, Get, Header, Put, Query, StreamableFile } from '@nestjs/common';
import { attendanceSaveSchema, type AttendanceData, type AttendanceSaveInput, type AttendanceScreen, type AttendanceStudents, type DummySetup } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ExamAttendanceService } from './exam-attendance.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; saving attendance needs Full access. */
@Controller('exam-attendance')
export class ExamAttendanceController {
  constructor(private readonly attendance: ExamAttendanceService) {}

  @Get('screen')
  @RequireAccess('end-semester-attendance', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<AttendanceScreen> {
    return this.attendance.screen(positiveInt(cycleId));
  }

  @Get('students')
  @RequireAccess('end-semester-attendance', 'READ')
  students(@Query('cycleId') cycleId?: string, @Query('qpCode') qpCode?: string): Promise<AttendanceStudents> {
    const id = positiveInt(cycleId);
    if (id === undefined || !qpCode) throw new BadRequestException('Choose the exam cycle and question paper first.');
    return this.attendance.students(id, qpCode);
  }

  /** The institution header and exam name that the printed reports carry. */
  @Get('setup')
  @RequireAccess('end-semester-attendance', 'READ')
  setup(@Query('cycleId') cycleId?: string): Promise<DummySetup> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.attendance.setup(id);
  }

  @Get('export')
  @RequireAccess('end-semester-attendance', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="exam-attendance.xlsx"')
  async export(@Query('cycleId') cycleId?: string, @Query('qpCode') qpCode?: string, @Query('kind') kind?: string, @Query('hallId') hallId?: string): Promise<StreamableFile> {
    const id = positiveInt(cycleId);
    if (id === undefined || !qpCode) throw new BadRequestException('Choose the exam cycle and question paper first.');
    return new StreamableFile(await this.attendance.export(id, qpCode, kind === 'labels' ? 'labels' : 'absentees', positiveInt(hallId) ?? null));
  }

  @Get()
  @RequireAccess('end-semester-attendance', 'READ')
  data(@Query('cycleId') cycleId?: string): Promise<AttendanceData> {
    return this.attendance.data(positiveInt(cycleId) ?? null);
  }

  @Put()
  @RequireAccess('end-semester-attendance', 'FULL')
  save(@Body(new ZodPipe(attendanceSaveSchema)) body: AttendanceSaveInput, @CurrentUser() actor: AuthUser): Promise<AttendanceData> {
    return this.attendance.save(body, actor.id);
  }
}
