import { Module } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';
import { MastersController } from './masters.controller.js';

@Module({ controllers: [MastersController], providers: [LookupsService], exports: [LookupsService] })
export class LookupsModule {}
