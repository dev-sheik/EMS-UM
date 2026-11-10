import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { StudentExportService } from './student-export.service.js';
import { StudentImportService } from './student-import.service.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [AccessModule, LookupsModule],
  controllers: [StudentsController],
  providers: [StudentsService, StudentImportService, StudentExportService],
  exports: [StudentsService],
})
export class StudentsModule {}
