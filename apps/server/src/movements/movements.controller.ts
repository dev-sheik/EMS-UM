import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { movementSchema, type MovementInput, type MovementStudent } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MovementsService, type MovementsList, type MovementsScreen } from './movements.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Reading needs Read access; recording a transfer or rejoin needs Full access. */
@Controller('transfer-rejoin')
export class MovementsController {
  constructor(private readonly movements: MovementsService) {}

  @Get('screen')
  @RequireAccess('transfer-rejoin', 'READ')
  screen(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<MovementsScreen> {
    return this.movements.screen(positiveInt(year), positiveInt(branchId));
  }

  @Get()
  @RequireAccess('transfer-rejoin', 'READ')
  list(@Query('year') year?: string, @Query('branchId') branchId?: string): Promise<MovementsList> {
    return this.movements.list(positiveInt(year), positiveInt(branchId));
  }

  @Get('students/:id')
  @RequireAccess('transfer-rejoin', 'READ')
  student(@Param('id', ParseIntPipe) id: number): Promise<MovementStudent> {
    return this.movements.student(id);
  }

  @Post('students/:id')
  @RequireAccess('transfer-rejoin', 'FULL')
  record(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(movementSchema)) body: MovementInput, @CurrentUser() actor: AuthUser): Promise<MovementStudent> {
    return this.movements.record(id, body, actor.id);
  }
}
