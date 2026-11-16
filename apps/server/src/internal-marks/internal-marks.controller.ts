import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { marksSaveSchema, type MarksData, type MarksFilter, type MarksImportResult, type MarksSaveInput, type MarksScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { InternalMarksService } from './internal-marks.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
const filterOf = (cycleId?: string, batchYear?: string, branchId?: string, section?: string): MarksFilter => ({
  cycleId: positiveInt(cycleId) ?? null,
  batchYear: positiveInt(batchYear) ?? null,
  branchId: positiveInt(branchId) ?? null,
  section: section ?? '',
});
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Reading needs Read access; saving or importing marks needs Full access. */
@Controller('internal-marks')
export class InternalMarksController {
  constructor(private readonly marks: InternalMarksService) {}

  @Get('screen')
  @RequireAccess('internal-marks-processing', 'READ')
  screen(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string, @Query('section') section?: string): Promise<MarksScreen> {
    return this.marks.screen(filterOf(cycleId, batchYear, branchId, section));
  }

  /** The blank template. Declared before the plain GET so that "blank" is not read as a filter. */
  @Get('blank')
  @RequireAccess('internal-marks-processing', 'READ')
  @Header('Content-Type', XLSX)
  @Header('Content-Disposition', 'attachment; filename="internal-marks-blank.xlsx"')
  async blank(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string, @Query('section') section?: string): Promise<StreamableFile> {
    return new StreamableFile(await this.marks.template(filterOf(cycleId, batchYear, branchId, section)));
  }

  @Get('export')
  @RequireAccess('internal-marks-processing', 'READ')
  @Header('Content-Type', XLSX)
  @Header('Content-Disposition', 'attachment; filename="internal-marks.xlsx"')
  async export(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string, @Query('section') section?: string): Promise<StreamableFile> {
    return new StreamableFile(await this.marks.export(filterOf(cycleId, batchYear, branchId, section)));
  }

  /** Reads a filled template. dryRun=true only checks the file. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('internal-marks-processing', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  importFile(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthUser,
    @Query('cycleId') cycleId?: string,
    @Query('batchYear') batchYear?: string,
    @Query('branchId') branchId?: string,
    @Query('dryRun') dryRun?: string,
    @Query('skipInvalid') skipInvalid?: string,
  ): Promise<MarksImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.marks.importFile(file.buffer, filterOf(cycleId, batchYear, branchId), dryRun === 'true', skipInvalid === 'true', actor.id);
  }

  @Get()
  @RequireAccess('internal-marks-processing', 'READ')
  data(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string, @Query('section') section?: string): Promise<MarksData> {
    return this.marks.data(filterOf(cycleId, batchYear, branchId, section));
  }

  @Put()
  @RequireAccess('internal-marks-processing', 'FULL')
  save(
    @Body(new ZodPipe(marksSaveSchema)) body: MarksSaveInput,
    @CurrentUser() actor: AuthUser,
    @Query('batchYear') batchYear?: string,
    @Query('branchId') branchId?: string,
    @Query('section') section?: string,
  ): Promise<MarksData> {
    return this.marks.save(body, filterOf(String(body.cycleId), batchYear, branchId, section), actor.id);
  }
}
