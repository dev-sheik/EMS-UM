import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  lookupCreateSchema,
  subjectCreateSchema,
  type LookupCreateInput,
  type LookupOption,
  subjectUpdateSchema,
  type SubjectCreateInput,
  type SubjectRecord,
  type SubjectsList,
  type SubjectsScreen,
  type SubjectUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { SubjectsService } from './subjects.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; every change needs Full access. */
@Controller('subjects')
export class SubjectsController {
  constructor(
    private readonly subjects: SubjectsService,
    private readonly lookups: LookupsService,
  ) {}

  @Get('screen')
  @RequireAccess('subjects', 'READ')
  screen(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<SubjectsScreen> {
    return this.subjects.screen(positiveInt(year), positiveInt(branchId));
  }

  @Get()
  @RequireAccess('subjects', 'READ')
  list(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<SubjectsList> {
    return this.subjects.list(positiveInt(year), positiveInt(branchId));
  }

  @Post('boards')
  @RequireAccess('subjects', 'FULL')
  addBoard(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addBoard(body.name, actor.id);
  }

  @Post('departments')
  @RequireAccess('subjects', 'FULL')
  addDepartment(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addDepartment(body.name, actor.id);
  }

  @Post()
  @RequireAccess('subjects', 'FULL')
  create(@Body(new ZodPipe(subjectCreateSchema)) body: SubjectCreateInput, @CurrentUser() actor: AuthUser): Promise<SubjectRecord> {
    return this.subjects.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('subjects', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(subjectUpdateSchema)) body: SubjectUpdateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<SubjectRecord> {
    return this.subjects.update(id, body, actor.id);
  }

  @Post(':id/clone')
  @RequireAccess('subjects', 'FULL')
  clone(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<SubjectRecord> {
    return this.subjects.clone(id, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('subjects', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.subjects.remove(id, actor.id);
  }
}
