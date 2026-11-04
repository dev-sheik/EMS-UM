import { createHash, randomBytes } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import type { SessionUser } from '@ems/shared';
import { AccessService } from '../access/access.service.js';
import { isAddressAllowed } from '../common/ip.js';
import { env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const REUSE_GRACE_MS = 30 * 1000;

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: SessionUser;
}

interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Why a correct password still cannot sign in, or null when the account is usable. */
function accountProblem(
  user: { isActive: boolean; commencesOn: Date | null; expiresOn: Date | null },
  now: Date,
): 'inactive' | 'not_started' | 'expired' | null {
  if (!user.isActive) return 'inactive';
  if (user.commencesOn && user.commencesOn > now) return 'not_started';
  if (user.expiresOn && user.expiresOn < now) return 'expired';
  return null;
}

@Injectable()
export class AuthService {
  /** In-memory login throttle: failures per ip + login ID. Fine for a single local server. */
  private readonly failures = new Map<string, { count: number; first: number }>();
  private dummyHash?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly accessService: AccessService,
  ) {}

  async login(loginId: string, password: string, client: ClientInfo): Promise<IssuedSession> {
    const key = `${client.ip ?? '-'}|${loginId.toLowerCase()}`;
    this.assertNotThrottled(key);

    const user = await this.prisma.user.findUnique({
      where: { loginId },
      include: { restrictions: true },
    });
    // Always run one bcrypt comparison so response time does not reveal whether the user exists.
    const hash = user?.passwordHash ?? (this.dummyHash ??= bcrypt.hashSync('not-a-real-password', 12));
    const passwordOk = await bcrypt.compare(password, hash);

    const now = new Date();
    const reason = user && passwordOk ? this.signInProblem(user, now, client.ip) : 'bad_credentials';

    if (reason || !user) {
      this.recordFailure(key);
      await this.audit(user?.id ?? null, 'LOGIN_FAILED', { loginId, reason }, client.ip);
      throw new UnauthorizedException('Invalid login ID or password');
    }

    this.failures.delete(key);
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
    await this.audit(user.id, 'LOGIN', undefined, client.ip);
    return this.createSession(user.id, client);
  }

  async refresh(refreshToken: string, client: ClientInfo): Promise<IssuedSession> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { user: true },
    });
    if (!session) throw new UnauthorizedException();

    if (session.revokedAt) {
      // Two requests (such as two tabs) can race with the same token. Within a short grace
      // period just reject; later reuse of a revoked token is treated as theft.
      if (Date.now() - session.revokedAt.getTime() < REUSE_GRACE_MS) {
        throw new UnauthorizedException();
      }
      await this.prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit(session.userId, 'REFRESH_REUSE_DETECTED', undefined, client.ip);
      throw new UnauthorizedException();
    }

    const now = new Date();
    const { user } = session;
    if (
      session.expiresAt < now ||
      !user.isActive ||
      (user.expiresOn && user.expiresOn < now)
    ) {
      throw new UnauthorizedException();
    }

    await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: now } });
    return this.createSession(user.id, client);
  }

  async logout(refreshToken: string | undefined, client: ClientInfo): Promise<void> {
    if (!refreshToken) return;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (session && !session.revokedAt) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      await this.audit(session.userId, 'LOGOUT', undefined, client.ip);
    }
  }

  async getSessionUser(userId: number): Promise<SessionUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) throw new UnauthorizedException();
    const access = await this.accessService.getAccessMap(user.id);
    return { id: user.id, loginId: user.loginId, name: user.name, access };
  }

  /** Why a correct password still cannot sign in, or null. Address rules apply at sign-in only. */
  private signInProblem(
    user: {
      isActive: boolean;
      commencesOn: Date | null;
      expiresOn: Date | null;
      loginRestricted: boolean;
      restrictions: { type: 'IP' | 'MAC' | 'SUBNET'; value: string }[];
    },
    now: Date,
    ip: string | undefined,
  ): string | null {
    const problem = accountProblem(user, now);
    if (problem) return problem;
    if (user.loginRestricted && !isAddressAllowed(ip, user.restrictions)) return 'address_not_allowed';
    return null;
  }

  private async createSession(userId: number, client: ClientInfo): Promise<IssuedSession> {
    const user = await this.getSessionUser(userId);
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_HOURS * 3_600_000);

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(refreshToken),
        ip: client.ip,
        userAgent: client.userAgent?.slice(0, 255),
        expiresAt: refreshExpiresAt,
      },
    });

    const expiresIn = env.ACCESS_TOKEN_TTL_MINUTES * 60;
    const accessToken = await new SignJWT({ loginId: user.loginId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id))
      .setIssuedAt()
      .setExpirationTime(`${expiresIn}s`)
      .sign(secret);

    return { accessToken, expiresIn, refreshToken, refreshExpiresAt, user };
  }

  private assertNotThrottled(key: string): void {
    const entry = this.failures.get(key);
    if (!entry) return;
    if (Date.now() - entry.first > FAILURE_WINDOW_MS) {
      this.failures.delete(key);
    } else if (entry.count >= MAX_FAILURES) {
      throw new HttpException('Too many failed attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private recordFailure(key: string): void {
    const entry = this.failures.get(key);
    if (entry && Date.now() - entry.first <= FAILURE_WINDOW_MS) {
      entry.count += 1;
    } else {
      this.failures.set(key, { count: 1, first: Date.now() });
    }
  }

  private async audit(
    userId: number | null,
    action: string,
    details: Record<string, string | null> | undefined,
    ip: string | undefined,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: { userId, action, entity: 'auth', details, ip },
    });
  }
}
