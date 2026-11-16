import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { qpOfferSchema, type QpHistory, type QpOfferInput, type QpOrder, type QpSettingData, type QpSettingScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { QpSettingService } from './qp-setting.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Question Paper Setting and Receipts: reading needs Read access; making, changing or deleting requests needs Full access. */
@Controller('qp-setting')
export class QpSettingController {
  constructor(private readonly qp: QpSettingService) {}

  @Get('screen')
  @RequireAccess('qp-setting-receipts', 'READ')
  screen(@Query('cycleId') cycleId?: string): Promise<QpSettingScreen> {
    return this.qp.screen(positiveInt(cycleId));
  }

  @Get('history')
  @RequireAccess('qp-setting-receipts', 'READ')
  history(@Query('subjectId') subjectId?: string, @Query('setterId') setterId?: string, @Query('cycleId') cycleId?: string): Promise<QpHistory> {
    return this.qp.history(positiveInt(subjectId) ?? null, positiveInt(setterId) ?? null, positiveInt(cycleId) ?? null);
  }

  @Get('offers/:id/order')
  @RequireAccess('qp-setting-receipts', 'READ')
  order(@Param('id', ParseIntPipe) id: number): Promise<QpOrder> {
    return this.qp.order(id);
  }

  @Get()
  @RequireAccess('qp-setting-receipts', 'READ')
  data(@Query('cycleId') cycleId?: string): Promise<QpSettingData> {
    return this.qp.data(positiveInt(cycleId) ?? null);
  }

  @Post('offers')
  @RequireAccess('qp-setting-receipts', 'FULL')
  create(@Body(new ZodPipe(qpOfferSchema)) body: QpOfferInput, @CurrentUser() actor: AuthUser): Promise<QpSettingData> {
    return this.qp.create(body, actor.id);
  }

  @Put('offers/:id')
  @RequireAccess('qp-setting-receipts', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(qpOfferSchema)) body: QpOfferInput, @CurrentUser() actor: AuthUser): Promise<QpSettingData> {
    return this.qp.update(id, body, actor.id);
  }

  @Delete('offers/:id')
  @RequireAccess('qp-setting-receipts', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<QpSettingData> {
    return this.qp.remove(id, actor.id);
  }
}
