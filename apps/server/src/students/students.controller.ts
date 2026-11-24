import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, ParseIntPipe, Post, Put, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  STUDENT_PHOTO_MAX_BYTES,
  lookupCreateSchema,
  REGISTER_CATEGORIES,
  registerGenerateSchema,
  registerManualSchema,
  studentCreateSchema,
  type LookupCreateInput,
  type LookupOption,
  type RegisterGenerateInput,
  type RegisterGenerateResult,
  type RegisterManualInput,
  type RegisterPreview,
  studentUpdateSchema,
  type StudentCreateInput,
  type StudentDetail,
  type StudentImportResult,
  type StudentsList,
  type StudentsScreen,
  type StudentUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { RegisterNumbersService } from './register-numbers.service.js';
import { StudentExportService } from './student-export.service.js';
import { StudentImportService } from './student-import.service.js';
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
    private readonly importer: StudentImportService,
    private readonly exporter: StudentExportService,
    private readonly registerNumbers: RegisterNumbersService,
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

  /**
   * Students of a year as an Excel workbook, for one branch or (without branchId) every branch. Same columns as the import.
   * It includes parent contact and identification numbers, so it needs Full access. Declared before ':id'.
   */
  @Get('export')
  @RequireAccess('students', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="students.xlsx"')
  async exportStudents(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<StreamableFile> {
    return new StreamableFile(await this.exporter.build(positiveInt(year), positiveInt(branchId)));
  }

  /** A blank workbook with the column names and a sheet explaining each one. Declared before ':id' so it is not read as an id. */
  @Get('import/template')
  @RequireAccess('students', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="student-import-template.xlsx"')
  async importTemplate(): Promise<StreamableFile> {
    return new StreamableFile(await this.importer.template());
  }

  /** Upload a student list. dryRun=true only checks it; otherwise every row is saved, or none if any row has an error. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('students', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  importStudents(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('dryRun') dryRun: string | undefined,
    @Query('skipInvalid') skipInvalid: string | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<StudentImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.importer.run(file.buffer, dryRun === 'true', actor.id, skipInvalid === 'true');
  }

  /** What a register-number run would do for a branch and year; saves nothing. Declared before ':id'. */
  @Get('register-numbers/preview')
  @RequireAccess('students', 'FULL')
  registerPreview(
    @Query('year') year?: string,
    @Query('branchId') branchId?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('startSerial') startSerial?: string,
    @Query('admissionMode') admissionMode?: string,
  ): Promise<RegisterPreview> {
    const y = positiveInt(year);
    const b = positiveInt(branchId);
    if (y === undefined || b === undefined) throw new BadRequestException('Choose an academic year and a branch.');
    const mode = REGISTER_CATEGORIES.find((c) => c.value === admissionMode)?.value ?? 'REGULAR';
    return this.registerNumbers.preview(y, b, sortBy === 'ADMISSION_NO' ? 'ADMISSION_NO' : 'NAME', sortDir === 'DESC' ? 'DESC' : 'ASC', positiveInt(startSerial), mode);
  }

  @Post('register-numbers/generate')
  @HttpCode(200)
  @RequireAccess('students', 'FULL')
  registerGenerate(
    @Body(new ZodPipe(registerGenerateSchema)) body: RegisterGenerateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<RegisterGenerateResult> {
    return this.registerNumbers.generate(body, actor.id);
  }

  /** One student's register number typed in by hand (lateral entry). */
  @Put(':id/register-number')
  @RequireAccess('students', 'FULL')
  registerManual(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(registerManualSchema)) body: RegisterManualInput,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.registerNumbers.setManual(id, body.registerNo, actor.id);
  }

  @Get(':id')
  @RequireAccess('students', 'READ')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<StudentDetail> {
    return this.students.detail(id, actor.id);
  }

  /** The passport-size photo, as stored. Not cached: it changes when a new one is uploaded. */
  @Get(':id/photo')
  @RequireAccess('students', 'READ')
  async photo(@Param('id', ParseIntPipe) id: number, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const photo = await this.students.getPhoto(id);
    if (!photo) throw new NotFoundException('This student has no photo');
    res.set({ 'Content-Type': photo.contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return new StreamableFile(photo.data);
  }

  @Put(':id/photo')
  @HttpCode(204)
  @RequireAccess('students', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: STUDENT_PHOTO_MAX_BYTES + 1, files: 1 } }))
  async setPhoto(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<void> {
    if (!file) throw new BadRequestException('Choose a photo to upload.');
    await this.students.setPhoto(id, file.buffer, actor.id);
  }

  @Delete(':id/photo')
  @HttpCode(204)
  @RequireAccess('students', 'FULL')
  removePhoto(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.students.removePhoto(id, actor.id);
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
