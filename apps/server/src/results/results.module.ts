import { Module } from '@nestjs/common';
import { ResultPublicationController } from './result-publication.controller.js';
import { ResultPublicationService } from './result-publication.service.js';

@Module({ controllers: [ResultPublicationController], providers: [ResultPublicationService], exports: [ResultPublicationService] })
export class ResultsModule {}
