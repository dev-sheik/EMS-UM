import { Module } from '@nestjs/common';
import { InternalTestsController } from './internal-tests.controller.js';
import { InternalTestsService } from './internal-tests.service.js';

@Module({ controllers: [InternalTestsController], providers: [InternalTestsService], exports: [InternalTestsService] })
export class InternalTestsModule {}
