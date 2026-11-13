import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { StrengthReportController } from './strength-report.controller.js';
import { StrengthReportService } from './strength-report.service.js';

@Module({
  imports: [LookupsModule],
  controllers: [StrengthReportController],
  providers: [StrengthReportService],
})
export class StrengthReportModule {}
