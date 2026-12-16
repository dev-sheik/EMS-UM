import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { InternalTestsModule } from '../internal-tests/internal-tests.module.js';
import { InternalTestTimetableController } from './internal-test-timetable.controller.js';
import { InternalTestTimetableService } from './internal-test-timetable.service.js';

@Module({
  imports: [InternalTestsModule, LookupsModule],
  controllers: [InternalTestTimetableController],
  providers: [InternalTestTimetableService],
})
export class InternalTestTimetableModule {}
