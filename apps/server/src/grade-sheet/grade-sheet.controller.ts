import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { gradeSheetIssueSchema, type GradeSheet, type GradeSheetIssued, type GradeSheetIssueInput, type GradeSheetScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { GradeSheetService } from './grade-sheet.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading and previewing needs Read access; printing a sheet records an issue and needs Full access. */
@Controller('grade-sheets')
export class GradeSheetController {
  constructor(private readonly sheets: GradeSheetService) {}

  @Get('screen')
  @RequireAccess('consolidated-grade-sheet', 'READ')
  screen(@Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<GradeSheetScreen> {
    return this.sheets.screen(positiveInt(batchYear), positiveInt(branchId));
  }

  @Get('student/:id')
  @RequireAccess('consolidated-grade-sheet', 'READ')
  sheet(@Param('id', ParseIntPipe) id: number): Promise<GradeSheet> {
    return this.sheets.sheet(id);
  }

  @Post('issue')
  @HttpCode(200)
  @RequireAccess('consolidated-grade-sheet', 'FULL')
  issue(@Body(new ZodPipe(gradeSheetIssueSchema)) body: GradeSheetIssueInput, @CurrentUser() actor: AuthUser): Promise<GradeSheetIssued> {
    return this.sheets.issue(body, actor.id);
  }
}
