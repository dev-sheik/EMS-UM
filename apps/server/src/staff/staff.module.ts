import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { LookupsModule } from '../lookups/lookups.module.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [AccessModule, LookupsModule],
  controllers: [StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
