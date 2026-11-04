import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import {
  finalClassificationSchemeSchema,
  nonLetterGradeSchema,
  semesterGradeSchemeSchema,
  type FinalClassificationScheme,
  type FinalClassificationSchemeInput,
  type NonLetterGradeInput,
  type NonLetterGradeRecord,
  type SemesterGradeScheme,
  type SemesterGradeSchemeInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { FinalClassificationService } from './final-classification.service.js';
import { NonLetterGradesService } from './non-letter-grades.service.js';
import { SemesterGradesService } from './semester-grades.service.js';

/** Reading needs Read access; every change needs Full access. */
@Controller('non-letter-grades')
export class NonLetterGradesController {
  constructor(private readonly service: NonLetterGradesService) {}

  @Get()
  @RequireAccess('non-letter-grades', 'READ')
  list(): Promise<NonLetterGradeRecord[]> {
    return this.service.list();
  }

  @Post()
  @RequireAccess('non-letter-grades', 'FULL')
  create(@Body(new ZodPipe(nonLetterGradeSchema)) body: NonLetterGradeInput, @CurrentUser() actor: AuthUser): Promise<NonLetterGradeRecord> {
    return this.service.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('non-letter-grades', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(nonLetterGradeSchema)) body: NonLetterGradeInput, @CurrentUser() actor: AuthUser): Promise<NonLetterGradeRecord> {
    return this.service.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('non-letter-grades', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.service.remove(id, actor.id);
  }
}

@Controller('semester-grades')
export class SemesterGradesController {
  constructor(private readonly service: SemesterGradesService) {}

  @Get()
  @RequireAccess('semester-grades', 'READ')
  list(): Promise<SemesterGradeScheme[]> {
    return this.service.list();
  }

  @Post()
  @RequireAccess('semester-grades', 'FULL')
  create(@Body(new ZodPipe(semesterGradeSchemeSchema)) body: SemesterGradeSchemeInput, @CurrentUser() actor: AuthUser): Promise<SemesterGradeScheme> {
    return this.service.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('semester-grades', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(semesterGradeSchemeSchema)) body: SemesterGradeSchemeInput, @CurrentUser() actor: AuthUser): Promise<SemesterGradeScheme> {
    return this.service.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('semester-grades', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.service.remove(id, actor.id);
  }
}

@Controller('final-classification')
export class FinalClassificationController {
  constructor(private readonly service: FinalClassificationService) {}

  @Get()
  @RequireAccess('final-classification', 'READ')
  list(): Promise<FinalClassificationScheme[]> {
    return this.service.list();
  }

  @Post()
  @RequireAccess('final-classification', 'FULL')
  create(@Body(new ZodPipe(finalClassificationSchemeSchema)) body: FinalClassificationSchemeInput, @CurrentUser() actor: AuthUser): Promise<FinalClassificationScheme> {
    return this.service.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('final-classification', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(finalClassificationSchemeSchema)) body: FinalClassificationSchemeInput, @CurrentUser() actor: AuthUser): Promise<FinalClassificationScheme> {
    return this.service.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('final-classification', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.service.remove(id, actor.id);
  }
}
