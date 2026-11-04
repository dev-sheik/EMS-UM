import { Module } from '@nestjs/common';
import { FinalClassificationService } from './final-classification.service.js';
import { FinalClassificationController, NonLetterGradesController, SemesterGradesController } from './grades.controllers.js';
import { NonLetterGradesService } from './non-letter-grades.service.js';
import { SemesterGradesService } from './semester-grades.service.js';

@Module({
  controllers: [NonLetterGradesController, SemesterGradesController, FinalClassificationController],
  providers: [NonLetterGradesService, SemesterGradesService, FinalClassificationService],
  exports: [NonLetterGradesService, SemesterGradesService, FinalClassificationService],
})
export class GradesModule {}
