import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { examHallSchema, type ExamHallInput, type ExamHallRecord } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ExamHallsService } from './exam-halls.service.js';

/** Reading needs Read access; every change needs Full access. */
@Controller('exam-halls')
export class ExamHallsController {
  constructor(private readonly halls: ExamHallsService) {}

  @Get()
  @RequireAccess('exam-halls', 'READ')
  list(): Promise<ExamHallRecord[]> {
    return this.halls.list();
  }

  @Post()
  @RequireAccess('exam-halls', 'FULL')
  create(@Body(new ZodPipe(examHallSchema)) body: ExamHallInput, @CurrentUser() actor: AuthUser): Promise<ExamHallRecord> {
    return this.halls.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('exam-halls', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(examHallSchema)) body: ExamHallInput, @CurrentUser() actor: AuthUser): Promise<ExamHallRecord> {
    return this.halls.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('exam-halls', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.halls.remove(id, actor.id);
  }
}
