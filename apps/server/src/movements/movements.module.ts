import { Module } from '@nestjs/common';
import { LookupsModule } from '../lookups/lookups.module.js';
import { MovementsController } from './movements.controller.js';
import { MovementsService } from './movements.service.js';

@Module({ imports: [LookupsModule], controllers: [MovementsController], providers: [MovementsService], exports: [MovementsService] })
export class MovementsModule {}
