import { Module } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';

@Module({ providers: [LookupsService], exports: [LookupsService] })
export class LookupsModule {}
