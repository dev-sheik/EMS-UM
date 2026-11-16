import { Module } from '@nestjs/common';
import { InternalTestsModule } from '../internal-tests/internal-tests.module.js';
import { SeatingPlansController } from './seating-plans.controller.js';
import { SeatingLookupService } from './seating-lookup.service.js';
import { SeatingPlansService } from './seating-plans.service.js';

@Module({
  imports: [InternalTestsModule],
  controllers: [SeatingPlansController],
  providers: [SeatingPlansService, SeatingLookupService],
  exports: [SeatingLookupService],
})
export class SeatingPlansModule {}
