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

const positive = (value?: string): number | undefined => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; every change needs Full access. */
@Controller('programmes')
export class ProgrammesController {
  constructor(private readonly programmes: ProgrammesService) {}

  @Get('screen')
  @RequireAccess('programmes-branches', 'READ')
  screen(@Query('selected') selected?: string, @Query('year') year?: string): Promise<ProgrammesScreen> {
    return this.programmes.screen(positive(selected), positive(year));
  }

  /** The fee structure a student of this branch and batch follows. */
  @Get('fees')
  @RequireAccess('programmes-branches', 'READ')
  fees(@Query('branchId', ParseIntPipe) branchId: number, @Query('batchYear', ParseIntPipe) batchYear: number) {
    return this.programmes.feesForBatch(branchId, batchYear);
  }

  @Get(':id')
  @RequireAccess('programmes-branches', 'READ')
  detail(@Param('id', ParseIntPipe) id: number, @Query('year') year?: string): Promise<ProgrammeDetail> {
    return this.programmes.detail(id, positive(year));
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

  /** Removes one academic year's own details. */
  @Delete(':id/versions/:year')
  @RequireAccess('programmes-branches', 'FULL')
  removeVersion(@Param('id', ParseIntPipe) id: number, @Param('year', ParseIntPipe) year: number, @CurrentUser() actor: AuthUser): Promise<ProgrammeDetail> {
    return this.programmes.removeVersion(id, year, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('programmes-branches', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.programmes.remove(id, actor.id);
  }
}
