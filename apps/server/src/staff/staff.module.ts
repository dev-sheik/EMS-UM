import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { StaffController } from './staff.controller.js';
import { StaffExportService } from './staff-export.service.js';
import { StaffImportService } from './staff-import.service.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [AccessModule, LookupsModule],
  controllers: [StaffController],
  providers: [StaffService, StaffImportService, StaffExportService],
  exports: [StaffService],
})
export class StaffModule {}
