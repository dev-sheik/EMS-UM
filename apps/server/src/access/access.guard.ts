import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasAccess } from '@ems/shared';
import type { AuthedRequest } from '../auth/auth.types.js';
import { AccessService } from './access.service.js';
import { ACCESS_KEY, type RequiredAccess } from './require-access.decorator.js';

/** Runs after JwtAuthGuard. Checks @RequireAccess on the route or its controller. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredAccess | undefined>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const user = context.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new ForbiddenException();

    const map = await this.access.getAccessMap(user.id);
    if (!hasAccess(map[required.module], required.level)) {
      throw new ForbiddenException('You do not have access to this function.');
    }
    return true;
  }
}
