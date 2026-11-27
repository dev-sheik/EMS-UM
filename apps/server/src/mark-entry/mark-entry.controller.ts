import { BadRequestException, Controller, Get, Header, HttpCode, Post, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { MarkEntryData, MarkEntryFilter, MarkEntryScreen, PaperKind, SubjectImportResult } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { MarkEntryService } from './mark-entry.service.js';
import { markSheetWorkbook } from './mark-sheet.workbook.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const PAPERS: readonly PaperKind[] = ['REGULAR', 'ARREAR', 'BOTH'];

interface FilterQuery {
  cycleId?: string;
  batchYear?: string;
  branchId?: string;
  papers?: string;
  qpCode?: string;
}
const filterOf = (q: FilterQuery): MarkEntryFilter => ({
  cycleId: positiveInt(q.cycleId),
  batchYear: positiveInt(q.batchYear),
  branchId: positiveInt(q.branchId),
  papers: PAPERS.includes(q.papers as PaperKind) ? (q.papers as PaperKind) : 'BOTH',
  qpCode: (q.qpCode ?? '').trim(),
});

/** Mark Entry (consolidated): reading needs Read access; uploading marks needs Full access. */
@Controller('mark-entry')
export class MarkEntryController {
  constructor(private readonly marks: MarkEntryService) {}

  @Get('screen')
  @RequireAccess('mark-entry', 'READ')
  screen(): Promise<MarkEntryScreen> {
    return this.marks.screen();
  }

  /** The mark sheet of the filter, filled with the students, papers, maxima and any marks stored. */
  @Get('export')
  @RequireAccess('mark-entry', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="mark-sheet.xlsx"')
  async export(@Query() q: FilterQuery, @CurrentUser() actor: AuthUser): Promise<StreamableFile> {
    return new StreamableFile(await this.marks.export(filterOf(q), actor.id));
  }

  /** The empty layout of the mark sheet. */
  @Get('template')
  @RequireAccess('mark-entry', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="mark-sheet-template.xlsx"')
  async template(): Promise<StreamableFile> {
    return new StreamableFile(await markSheetWorkbook([], 'Mark sheet template'));
  }

  /** Checks (dryRun=true) or saves an uploaded mark sheet. Nothing is saved unless every row is correct. */
  @Post('import')
  @HttpCode(200)
  @RequireAccess('mark-entry', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  import(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Query() q: FilterQuery & { dryRun?: string },
    @CurrentUser() actor: AuthUser,
  ): Promise<SubjectImportResult> {
    if (!file) throw new BadRequestException('Choose an Excel file to upload.');
    return this.marks.import(file.buffer, filterOf(q), q.dryRun === 'true', actor.id);
  }

  @Get()
  @RequireAccess('mark-entry', 'READ')
  data(@Query() q: FilterQuery): Promise<MarkEntryData> {
    return this.marks.data(filterOf(q));
  }
}
