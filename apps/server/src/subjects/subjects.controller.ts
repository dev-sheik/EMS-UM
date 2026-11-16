import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseIntPipe, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  lookupCreateSchema,
  subjectCreateSchema,
  subjectMigrateSchema,
  type LookupCreateInput,
  type LookupOption,
  subjectUpdateSchema,
  type SubjectCreateInput,
  type SubjectImportResult,
  type SubjectMigrateInput,
  type SubjectMigrateResult,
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
import { SubjectExportService } from './subject-export.service.js';
import { SubjectImportService } from './subject-import.service.js';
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
    private readonly importer: SubjectImportService,
    private readonly exporter: SubjectExportService,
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

  /** Subjects of a year as an Excel workbook, for one branch or (without branchId) every branch. Same columns as the import. */
  @Get('export')
  @RequireAccess('subjects', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="subjects.xlsx"')
  async exportSubjects(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<StreamableFile> {
    return new StreamableFile(await this.exporter.build(positiveInt(year), positiveInt(branchId)));
  }

  /** A blank workbook with the column names and a sheet explaining each one. */
  @Get('import/template')
  @RequireAccess('subjects', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="subject-import-template.xlsx"')
  async importTemplate(): Promise<StreamableFile> {
    return new StreamableFile(await this.importer.template());
  }

  /** Upload a course list. dryRun=true only checks it; otherwise every row is saved, or none if any row has an error. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('subjects', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  importSubjects(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('dryRun') dryRun: string | undefined,
    @Query('skipInvalid') skipInvalid: string | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<SubjectImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.importer.run(file.buffer, dryRun === 'true', actor.id, skipInvalid === 'true');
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

  /** Carries chosen subjects over to another year / course under new codes. All or nothing. */
  @Post('migrate')
  @HttpCode(200)
  @RequireAccess('subjects', 'FULL')
  migrate(@Body(new ZodPipe(subjectMigrateSchema)) body: SubjectMigrateInput, @CurrentUser() actor: AuthUser): Promise<SubjectMigrateResult> {
    return this.subjects.migrate(body, actor.id);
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
