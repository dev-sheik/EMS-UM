import { BadRequestException, Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import type { StrengthData, StrengthScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import { StrengthReportService } from './strength-report.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** A read-only report: Read access is enough, and the Excel file is part of reading. */
@Controller('student-strength')
export class StrengthReportController {
  constructor(private readonly report: StrengthReportService) {}

  @Get('screen')
  @RequireAccess('student-strength-abstract', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<StrengthScreen> {
    return this.report.screen(positiveInt(cycleId));
  }

  @Get('export')
  @RequireAccess('student-strength-abstract', 'READ')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="student-strength.xlsx"')
  async export(@Query('cycleId') cycleId?: string): Promise<StreamableFile> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return new StreamableFile(await this.report.export(id));
  }

  @Get()
  @RequireAccess('student-strength-abstract', 'READ')
  data(@Query('cycleId') cycleId?: string): Promise<StrengthData> {
    return this.report.data(positiveInt(cycleId) ?? null);
  }
}
