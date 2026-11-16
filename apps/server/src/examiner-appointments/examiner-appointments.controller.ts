import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { examinerAppointmentSchema, type ExaminerAppointmentInput, type ExaminerData, type ExaminerLetter, type ExaminerScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ExaminerAppointmentsService } from './examiner-appointments.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access (phone numbers need Full); appointing, changing and deleting need Full access. */
@Controller('examiner-appointments')
export class ExaminerAppointmentsController {
  constructor(private readonly examiners: ExaminerAppointmentsService) {}

  @Get('screen')
  @RequireAccess('examiner-appointments', 'READ')
  screen(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string): Promise<ExaminerScreen> {
    return this.examiners.screen(actor.id, positiveInt(cycleId));
  }

  @Get('appointments/:id/letter')
  @RequireAccess('examiner-appointments', 'READ')
  letter(@Param('id', ParseIntPipe) id: number): Promise<ExaminerLetter> {
    return this.examiners.letter(id);
  }

  @Get()
  @RequireAccess('examiner-appointments', 'READ')
  data(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string): Promise<ExaminerData> {
    return this.examiners.data(actor.id, positiveInt(cycleId) ?? null);
  }

  @Post('appointments')
  @RequireAccess('examiner-appointments', 'FULL')
  create(@CurrentUser() actor: AuthUser, @Body(new ZodPipe(examinerAppointmentSchema)) body: ExaminerAppointmentInput): Promise<ExaminerData> {
    return this.examiners.create(actor.id, body);
  }

  @Put('appointments/:id')
  @RequireAccess('examiner-appointments', 'FULL')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(examinerAppointmentSchema)) body: ExaminerAppointmentInput,
  ): Promise<ExaminerData> {
    return this.examiners.update(actor.id, id, body);
  }

  @Delete('appointments/:id')
  @RequireAccess('examiner-appointments', 'FULL')
  remove(@CurrentUser() actor: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<ExaminerData> {
    return this.examiners.remove(actor.id, id);
  }
}
