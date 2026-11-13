import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { NominalRollController } from './nominal-roll.controller.js';
import { NominalRollService } from './nominal-roll.service.js';

@Module({
  imports: [LookupsModule],
  controllers: [NominalRollController],
  providers: [NominalRollService],
  exports: [NominalRollService],
})
export class NominalRollModule {}
