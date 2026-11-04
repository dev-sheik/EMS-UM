import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import {
  holidaySchema,
  sundaysSchema,
  type HolidayInput,
  type HolidayRecord,
  type HolidaysList,
  type SundaysInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { HolidaysService } from './holidays.service.js';

/** Reading needs Read access; every change needs Full access. */
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  @Get()
  @RequireAccess('holidays', 'READ')
  list(@Query('year') year?: string): Promise<HolidaysList> {
    const n = Number(year);
    return this.holidays.list(Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : new Date().getFullYear());
  }

  @Post('sundays')
  @RequireAccess('holidays', 'FULL')
  addSundays(@Body(new ZodPipe(sundaysSchema)) body: SundaysInput, @CurrentUser() actor: AuthUser): Promise<HolidaysList> {
    return this.holidays.addSundays(body.year, actor.id);
  }

  @Post()
  @RequireAccess('holidays', 'FULL')
  create(@Body(new ZodPipe(holidaySchema)) body: HolidayInput, @CurrentUser() actor: AuthUser): Promise<HolidayRecord> {
    return this.holidays.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('holidays', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(holidaySchema)) body: HolidayInput, @CurrentUser() actor: AuthUser): Promise<HolidayRecord> {
    return this.holidays.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('holidays', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.holidays.remove(id, actor.id);
  }
}
