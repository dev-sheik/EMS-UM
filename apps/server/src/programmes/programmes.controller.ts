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
  clone(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser, @Query('year') year?: string): Promise<ProgrammeDetail> {
    const y = Number(year);
    return this.programmes.clone(id, actor.id, Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : undefined);
  }

  /** Removes one academic year's own details. */
  @Delete(':id/versions/:year')
  @RequireAccess('programmes-branches', 'FULL')
  removeVersion(@Param('id', ParseIntPipe) id: number, @Param('year', ParseIntPipe) year: number, @CurrentUser() actor: AuthUser): Promise<ProgrammeDetail> {
    return this.programmes.removeVersion(id, year, actor.id);
  }

  /** Gives what is directly under a record its own details for a year, from this record's configuration. */
  @Post(':id/copy-children')
  @HttpCode(200)
  @RequireAccess('programmes-branches', 'FULL')
  copyChildren(@Param('id', ParseIntPipe) id: number, @Query('year', ParseIntPipe) year: number, @CurrentUser() actor: AuthUser): Promise<{ created: number; skipped: number }> {
    return this.programmes.copyChildren(id, year, actor.id);
  }

  /** Deletes the record, or only the given year's details when it has several years (see the service). */
  @Delete(':id')
  @RequireAccess('programmes-branches', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser, @Query('year') year?: string): Promise<{ deleted: boolean }> {
    const y = Number(year);
    return this.programmes.remove(id, actor.id, Number.isInteger(y) && y > 0 ? y : undefined);
  }
}
