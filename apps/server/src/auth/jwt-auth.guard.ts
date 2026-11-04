import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import type { AuthedRequest } from './auth.types.js';

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

/** Registered globally: every route needs a valid access token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();

    try {
      const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
      request.user = { id: Number(payload.sub), loginId: String(payload.loginId) };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
