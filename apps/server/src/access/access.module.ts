import { Module } from '@nestjs/common';
import { AccessGuard } from './access.guard.js';
import { AccessService } from './access.service.js';

@Module({
  providers: [AccessService, AccessGuard],
  exports: [AccessService, AccessGuard],
})
export class AccessModule {}
