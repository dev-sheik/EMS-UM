import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { SubjectImportService } from './subject-import.service.js';
import { SubjectsController } from './subjects.controller.js';
import { SubjectsService } from './subjects.service.js';

@Module({
  imports: [LookupsModule],
  controllers: [SubjectsController],
  providers: [SubjectsService, SubjectImportService],
  exports: [SubjectsService],
})
export class SubjectsModule {}
