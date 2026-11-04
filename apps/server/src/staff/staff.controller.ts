import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  lookupCreateSchema,
  staffCreateSchema,
  staffUpdateSchema,
  type LookupCreateInput,
  type LookupOption,
  type StaffDetail,
  type StaffInput,
  type StaffScreen,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { StaffService } from './staff.service.js';

/** Reading needs Read access (contact and bank details need Full); every change needs Full access. */
@Controller('staff')
export class StaffController {
  constructor(
    private readonly staff: StaffService,
    private readonly lookups: LookupsService,
  ) {}

  @Get('screen')
  @RequireAccess('staff', 'READ')
  screen(@Query('selected') selected: string | undefined, @CurrentUser() actor: AuthUser): Promise<StaffScreen> {
    const id = Number(selected);
    return this.staff.screen(actor.id, Number.isInteger(id) && id > 0 ? id : undefined);
  }

  @Post('boards')
  @RequireAccess('staff', 'FULL')
  addBoard(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addBoard(body.name, actor.id);
  }

  @Post('departments')
  @RequireAccess('staff', 'FULL')
  addDepartment(@Body(new ZodPipe(lookupCreateSchema)) body: LookupCreateInput, @CurrentUser() actor: AuthUser): Promise<LookupOption> {
    return this.lookups.addDepartment(body.name, actor.id);
  }

  @Get(':id')
  @RequireAccess('staff', 'READ')
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<StaffDetail> {
    return this.staff.detail(id, actor.id);
  }

  @Post()
  @RequireAccess('staff', 'FULL')
  create(@Body(new ZodPipe(staffCreateSchema)) body: StaffInput, @CurrentUser() actor: AuthUser): Promise<StaffDetail> {
    return this.staff.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('staff', 'FULL')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(staffUpdateSchema)) body: StaffInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<StaffDetail> {
    return this.staff.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('staff', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.staff.remove(id, actor.id);
  }
}
