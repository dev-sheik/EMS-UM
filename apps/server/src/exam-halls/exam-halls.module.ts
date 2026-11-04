import { Module } from '@nestjs/common';
import { ExamHallsController } from './exam-halls.controller.js';
import { ExamHallsService } from './exam-halls.service.js';

@Module({ controllers: [ExamHallsController], providers: [ExamHallsService], exports: [ExamHallsService] })
export class ExamHallsModule {}
