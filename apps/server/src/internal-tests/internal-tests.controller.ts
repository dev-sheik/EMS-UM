import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import {
  internalTestCreateSchema,
  internalTestUpdateSchema,
  type InternalTestCreateInput,
  type InternalTestRecord,
  type InternalTestsScreen,
  type InternalTestUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { InternalTestsService } from './internal-tests.service.js';

/** Reading needs Read access; every change needs Full access. */
@Controller('internal-tests')
export class InternalTestsController {
  constructor(private readonly tests: InternalTestsService) {}

  @Get('screen')
  @RequireAccess('internal-test-settings', 'READ')
  screen(): Promise<InternalTestsScreen> {
    return this.tests.screen();
  }

  @Post()
  @RequireAccess('internal-test-settings', 'FULL')
  create(@Body(new ZodPipe(internalTestCreateSchema)) body: InternalTestCreateInput, @CurrentUser() actor: AuthUser): Promise<InternalTestRecord> {
    return this.tests.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('internal-test-settings', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(internalTestUpdateSchema)) body: InternalTestUpdateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<InternalTestRecord> {
    return this.tests.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('internal-test-settings', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.tests.remove(id, actor.id);
  }
}
