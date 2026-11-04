import { Body, Controller, Get, ParseIntPipe, Param, Post, Put, Query } from '@nestjs/common';
import {
  userCreateSchema,
  userUpdateSchema,
  type UserCreateInput,
  type UserDetail,
  type UsersScreen,
  type UserUpdateInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { UsersService } from './users.service.js';

/** All user management needs Allow on the User Privileges module. */
@Controller('users')
@RequireAccess('user-privileges')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** First view of the screen: list, roles and one user's detail in a single call. */
  @Get('screen')
  screen(@Query('selected') selected?: string): Promise<UsersScreen> {
    const id = Number(selected);
    return this.users.screen(Number.isInteger(id) && id > 0 ? id : undefined);
  }

  @Get(':id')
  detail(@Param('id', ParseIntPipe) id: number): Promise<UserDetail> {
    return this.users.detail(id);
  }

  @Post()
  create(
    @Body(new ZodPipe(userCreateSchema)) body: UserCreateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserDetail> {
    return this.users.create(body, actor.id);
  }

  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(userUpdateSchema)) body: UserUpdateInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<UserDetail> {
    return this.users.update(id, body, actor.id);
  }
}
