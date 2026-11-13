import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  studentSubjectsSaveSchema,
  subjectChangeSchema,
  type NominalRollFilter,
  type RollSubject,
  type StudentSubjectsList,
  type StudentSubjectsSaveInput,
  type StudentSubjectsScreen,
  type StudentSubjectsView,
  type SubjectChangeInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { StudentSubjectsService } from './student-subjects.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; every change needs Full access. */
@Controller('student-subjects')
export class StudentSubjectsController {
  constructor(private readonly service: StudentSubjectsService) {}

  @Get('screen')
  @RequireAccess('student-subject-changes', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<StudentSubjectsScreen> {
    return this.service.screen(positiveInt(cycleId), positiveInt(batchYear), positiveInt(branchId));
  }

  @Get('list')
  @RequireAccess('student-subject-changes', 'READ')
  list(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<StudentSubjectsList> {
    const filter: NominalRollFilter = { cycleId: positiveInt(cycleId) ?? null, batchYear: positiveInt(batchYear) ?? null, branchId: positiveInt(branchId) ?? null };
    return this.service.list(filter);
  }

  @Get('subject-search')
  @RequireAccess('student-subject-changes', 'READ')
  search(@Query('cycleId') cycleId?: string, @Query('studentId') studentId?: string, @Query('q') q?: string): Promise<RollSubject[]> {
    const cycle = positiveInt(cycleId);
    const student = positiveInt(studentId);
    if (cycle === undefined || student === undefined) return Promise.resolve([]);
    return this.service.searchSubjects(cycle, student, q ?? '');
  }

  @Get('student/:studentId')
  @RequireAccess('student-subject-changes', 'READ')
  view(@Param('studentId', ParseIntPipe) studentId: number, @Query('cycleId') cycleId?: string): Promise<StudentSubjectsView> {
    return this.service.view(positiveInt(cycleId) ?? 0, studentId);
  }

  @Put('student/:studentId')
  @RequireAccess('student-subject-changes', 'FULL')
  save(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Body(new ZodPipe(studentSubjectsSaveSchema)) body: StudentSubjectsSaveInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<StudentSubjectsView> {
    return this.service.save(studentId, body, actor.id);
  }

  @Post('changes')
  @RequireAccess('student-subject-changes', 'FULL')
  record(@Body(new ZodPipe(subjectChangeSchema)) body: SubjectChangeInput, @CurrentUser() actor: AuthUser): Promise<StudentSubjectsView> {
    return this.service.recordChange(body, actor.id);
  }

  @Post('changes/:id/cancel')
  @HttpCode(200)
  @RequireAccess('student-subject-changes', 'FULL')
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<StudentSubjectsView> {
    return this.service.cancelChange(id, actor.id);
  }
}
