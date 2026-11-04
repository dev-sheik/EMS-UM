import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  programmeCreateSchema,
  programmeUpdateSchema,
  type ProgrammeCreateInput,
  type ProgrammeDetail,
  type ProgrammesScreen,
  type ProgrammeUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ProgrammesService } from './programmes.service.js';

/** Reading needs Read access; every change needs Full access. */
@Controller('programmes')
export class ProgrammesController {
  constructor(private readonly programmes: ProgrammesService) {}

  @Get('screen')
  @RequireAccess('programmes-branches', 'READ')
  screen(@Query('selected') selected?: string): Promise<ProgrammesScreen> {
    const id = Number(selected);
    return this.programmes.screen(Number.isInteger(id) && id > 0 ? id : undefined);
  }

  @Get(':id')
  @RequireAccess('programmes-branches', 'READ')
  detail(@Param('id', ParseIntPipe) id: number): Promise<ProgrammeDetail> {
    return this.programmes.detail(id);
  }

  @Post()
  @RequireAccess('programmes-branches', 'FULL')
  create(
    @Body(new ZodPipe(programmeCreateSchema)) body: ProgrammeCreateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<ProgrammeDetail> {
    return this.programmes.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('programmes-branches', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(programmeUpdateSchema)) body: ProgrammeUpdateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<ProgrammeDetail> {
    return this.programmes.update(id, body, actor.id);
  }

  @Post(':id/clone')
  @RequireAccess('programmes-branches', 'FULL')
  clone(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<ProgrammeDetail> {
    return this.programmes.clone(id, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('programmes-branches', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.programmes.remove(id, actor.id);
  }
}
