import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  lookupCreateSchema,
  studentCreateSchema,
  type LookupCreateInput,
  type LookupOption,
  studentUpdateSchema,
  type StudentCreateInput,
  type StudentDetail,
  type StudentsList,
  type StudentsScreen,
  type StudentUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { StudentsService } from './students.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access (parent contact and identification numbers need Full); every change needs Full access. */
@Controller('students')
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly lookups: LookupsService,
  ) {}

  @Get('screen')
  @RequireAccess('students', 'READ')
  screen(@CurrentUser() actor: AuthUser, @Query('year') year?: string, @Query('branchId') branchId?: string): Promise<StudentsScreen> {
    return this.students.screen(actor.id, positiveInt(year), positiveInt(branchId));
  }

  @Get()
  @RequireAccess('students', 'READ')
  list(@CurrentUser() actor: AuthUser, @Query('year') year?: string, @Query('branchId') branchId?: string): Promise<StudentsList> {
    return this.students.list(actor.id, positiveInt(year), positiveInt(branchId));
  }

  @Post('part-one')
  @RequireAccess('students', 'FULL')
  addPartOne(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addPartOne(body.name, actor.id);
  }

  @Get(':id')
  @RequireAccess('students', 'READ')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<StudentDetail> {
    return this.students.detail(id, actor.id);
  }

  @Post()
  @RequireAccess('students', 'FULL')
  create(@Body(new ZodPipe(studentCreateSchema)) body: StudentCreateInput, @CurrentUser() actor: AuthUser): Promise<StudentDetail> {
    return this.students.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('students', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(studentUpdateSchema)) body: StudentUpdateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<StudentDetail> {
    return this.students.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('students', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.students.remove(id, actor.id);
  }
}
