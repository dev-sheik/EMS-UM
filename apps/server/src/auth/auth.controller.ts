import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  loginRequestSchema,
  type LoginRequest,
  type LoginResponse,
  type SessionUser,
} from '@ems/shared';
import { env } from '../config/env.js';
import { readCookie } from '../common/cookies.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AuthService, type IssuedSession } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { Public } from './public.decorator.js';
import type { AuthUser } from './auth.types.js';

const REFRESH_COOKIE = 'ems_refresh';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginRequestSchema)) body: LoginRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const session = await this.auth.login(body.loginId, body.password, clientInfo(req));
    return this.respond(res, session);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const token = readCookie(req.headers.cookie, REFRESH_COOKIE);
    if (!token) throw new UnauthorizedException();
    try {
      return this.respond(res, await this.auth.refresh(token, clientInfo(req)));
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions());
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readCookie(req.headers.cookie, REFRESH_COOKIE), clientInfo(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<SessionUser> {
    return this.auth.getSessionUser(user.id);
  }

  private respond(res: Response, session: IssuedSession): LoginResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...cookieOptions(),
      expires: session.refreshExpiresAt,
    });
    return { accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user };
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.COOKIE_SECURE,
    path: '/api/auth',
  };
}

function clientInfo(req: Request) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}
