import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  cancelChangesSchema,
  type CancelChangesInput,
  nominalRollOptionsSchema,
  nominalRollSaveSchema,
  type AddableSubjects,
  type NominalRollData,
  type NominalRollFilter,
  type NominalRollOptions,
  type NominalRollPrintData,
  type NominalRollSaveInput,
  type RollImportResult,
  type NominalRollScreen,
  type RollSubjectChange,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { NominalRollExportService } from './nominal-roll-export.service.js';
import { NominalRollImportService } from './nominal-roll-import.service.js';
import { NominalRollService } from './nominal-roll.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

const filterOf = (cycleId?: string, batchYear?: string, branchId?: string): NominalRollFilter => ({
  cycleId: positiveInt(cycleId) ?? null,
  batchYear: positiveInt(batchYear) ?? null,
  branchId: positiveInt(branchId) ?? null,
});

/** Reading needs Read access; generating and saving need Full access. */
@Controller('nominal-roll')
export class NominalRollController {
  constructor(
    private readonly rolls: NominalRollService,
    private readonly exporter: NominalRollExportService,
    private readonly importer: NominalRollImportService,
  ) {}

  @Get('screen')
  @RequireAccess('nominal-roll', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollScreen> {
    return this.rolls.screen(positiveInt(cycleId), positiveInt(batchYear), positiveInt(branchId));
  }

  /**
   * The stored roll as an Excel workbook: format "grid" (Export #1, the papers in columns) or "list" (Export #2, a line
   * per semester with the subjects, their number and the fees payable). Declared before the plain GET.
   */
  @Get('export')
  @RequireAccess('nominal-roll', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="nominal-roll.xlsx"')
  async export(
    @Query('cycleId') cycleId?: string,
    @Query('batchYear') batchYear?: string,
    @Query('branchId') branchId?: string,
    @Query('format') format?: string,
  ): Promise<StreamableFile> {
    const f = filterOf(cycleId, batchYear, branchId);
    if (f.cycleId === null || f.batchYear === null || f.branchId === null) throw new BadRequestException('Choose the exam cycle, batch and programme / branch first.');
    return new StreamableFile(await this.exporter.build(f.cycleId, f.batchYear, f.branchId, format === 'list' ? 'list' : 'grid'));
  }

  /** The institution heading and student photos for printing the roll. */
  @Get('print')
  @RequireAccess('nominal-roll', 'READ')
  print(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollPrintData> {
    return this.rolls.printData(filterOf(cycleId, batchYear, branchId));
  }

  /** Subjects of a student's earlier semesters, to add for improvement. */
  @Get('addable')
  @RequireAccess('nominal-roll', 'FULL')
  addable(@Query('cycleId') cycleId?: string, @Query('studentId') studentId?: string): Promise<AddableSubjects> {
    const cycle = positiveInt(cycleId);
    const student = positiveInt(studentId);
    if (cycle === undefined || student === undefined) throw new BadRequestException('Choose the exam cycle and the student first.');
    return this.rolls.addable(cycle, student);
  }

  /** A student's active subject changes in a cycle. */
  @Get('changes')
  @RequireAccess('nominal-roll', 'READ')
  changes(@Query('cycleId') cycleId?: string, @Query('studentId') studentId?: string): Promise<RollSubjectChange[]> {
    const cycle = positiveInt(cycleId);
    const student = positiveInt(studentId);
    if (cycle === undefined || student === undefined) throw new BadRequestException('Choose the exam cycle and the student first.');
    return this.rolls.changes(cycle, student);
  }

  /** Deletes subject changes; the students go back to the subjects they were due to take. */
  @Post('changes/cancel')
  @HttpCode(200)
  @RequireAccess('nominal-roll', 'FULL')
  async cancelChanges(@Body(new ZodPipe(cancelChangesSchema)) body: CancelChangesInput, @CurrentUser() actor: AuthUser): Promise<{ cancelled: number }> {
    await this.rolls.cancelChanges(body.ids, actor.id);
    return { cancelled: body.ids.length };
  }

  /** The registration rules (also in Setup → Exam Settings → Registration). */
  @Put('options')
  @RequireAccess('nominal-roll', 'FULL')
  saveOptions(@Body(new ZodPipe(nominalRollOptionsSchema)) body: NominalRollOptions, @CurrentUser() actor: AuthUser): Promise<NominalRollOptions> {
    return this.rolls.saveOptions(body, actor.id);
  }

  /** A blank workbook for the arrear upload. Declared before the plain GET so that "import" is not read as a filter. */
  @Get('import/template')
  @RequireAccess('nominal-roll', 'FULL')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="arrears-import-template.xlsx"')
  async importTemplate(): Promise<StreamableFile> {
    return new StreamableFile(await this.importer.template());
  }

  /** Adds arrear and improvement subjects from a workbook. dryRun=true only checks the file. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('nominal-roll', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  importArrears(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query('cycleId') cycleId: string | undefined,
    @Query('batchYear') batchYear: string | undefined,
    @Query('branchId') branchId: string | undefined,
    @Query('dryRun') dryRun: string | undefined,
    @Query('skipInvalid') skipInvalid: string | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<RollImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.importer.run(file.buffer, filterOf(cycleId, batchYear, branchId), dryRun === 'true', skipInvalid === 'true', actor.id);
  }

  @Get()
  @RequireAccess('nominal-roll', 'READ')
  load(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollData> {
    return this.rolls.load(filterOf(cycleId, batchYear, branchId));
  }

  /** Builds a roll without saving it. Only a POST because it works out a lot, not because it changes anything. */
  @Post('auto')
  @HttpCode(200)
  @RequireAccess('nominal-roll', 'FULL')
  auto(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<NominalRollData> {
    return this.rolls.auto(filterOf(cycleId, batchYear, branchId));
  }

  @Put()
  @RequireAccess('nominal-roll', 'FULL')
  save(@Body(new ZodPipe(nominalRollSaveSchema)) body: NominalRollSaveInput, @CurrentUser() actor: AuthUser): Promise<NominalRollData> {
    return this.rolls.save(body, actor.id);
  }
}
