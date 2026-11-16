import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseIntPipe, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  lookupCreateSchema,
  staffCreateSchema,
  staffUpdateSchema,
  type LookupCreateInput,
  type LookupOption,
  type StaffDetail,
  type StaffImportResult,
  type StaffInput,
  type StaffScreen,
  type SubjectOption,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { StaffExportService } from './staff-export.service.js';
import { StaffImportService } from './staff-import.service.js';
import { StaffService } from './staff.service.js';

/** Reading needs Read access (contact and bank details need Full); every change needs Full access. */
@Controller('staff')
export class StaffController {
  constructor(
    private readonly staff: StaffService,
    private readonly lookups: LookupsService,
    private readonly importer: StaffImportService,
    private readonly exporter: StaffExportService,
  ) {}

  @Get('screen')
  @RequireAccess('staff', 'READ')
  screen(@Query('selected') selected: string | undefined, @CurrentUser() actor: AuthUser): Promise<StaffScreen> {
    const id = Number(selected);
    return this.staff.screen(actor.id, Number.isInteger(id) && id > 0 ? id : undefined);
  }

  /** Subjects of one year and course, to pick from when giving someone subjects to handle. */
  @Get('subject-options')
  @RequireAccess('staff', 'READ')
  subjectOptions(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<SubjectOption[]> {
    const y = Number(year);
    const b = Number(branchId);
    if (!Number.isInteger(y) || y < 2000 || y > 2100 || !Number.isInteger(b) || b <= 0) return Promise.resolve([]);
    return this.staff.subjectOptions(y, b);
  }

  @Post('boards')
  @RequireAccess('staff', 'FULL')
  addBoard(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addBoard(body.name, actor.id);
  }

  @Post('departments')
  @RequireAccess('staff', 'FULL')
  addDepartment(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addDepartment(body.name, actor.id);
  }

  /** Every staff member as an Excel workbook, same columns as the import. Contact and bank details are in it, so it needs Full access. */
  @Get('export')
  @RequireAccess('staff', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="staff.xlsx"')
  async exportStaff(): Promise<StreamableFile> {
    return new StreamableFile(await this.exporter.build());
  }

  /** A blank workbook with the column names and a sheet explaining each one. Declared before ':id' so it is not read as an id. */
  @Get('import/template')
  @RequireAccess('staff', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="staff-import-template.xlsx"')
  async importTemplate(): Promise<StreamableFile> {
    return new StreamableFile(await this.importer.template());
  }

  /** Upload a staff list. dryRun=true only checks it; otherwise every row is saved, or none if any row has an error. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('staff', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  importStaff(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('dryRun') dryRun: string | undefined,
    @Query('skipInvalid') skipInvalid: string | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<StaffImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.importer.run(file.buffer, dryRun === 'true', actor.id, skipInvalid === 'true');
  }

  @Get(':id')
  @RequireAccess('staff', 'READ')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<StaffDetail> {
    return this.staff.detail(id, actor.id);
  }

  @Post()
  @RequireAccess('staff', 'FULL')
  create(@Body(new ZodPipe(staffCreateSchema)) body: StaffInput, @CurrentUser() actor: AuthUser): Promise<StaffDetail> {
    return this.staff.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('staff', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(staffUpdateSchema)) body: StaffInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<StaffDetail> {
    return this.staff.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('staff', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.staff.remove(id, actor.id);
  }
}
