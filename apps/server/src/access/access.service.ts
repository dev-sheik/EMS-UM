import { Injectable } from '@nestjs/common';
import { ALL_MODULES, type AccessLevel } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** Effective level per module key. Modules not listed count as DENY. */
export type AccessMap = Record<string, AccessLevel>;

const RANK: Record<AccessLevel, number> = { DENY: 0, READ: 1, FULL: 2 };
const CACHE_TTL_MS = 30_000;

@Injectable()
export class AccessService {
  private readonly cache = new Map<number, { at: number; value: AccessMap }>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves a user's access in one query: the highest level across their roles
   * (a role with `grantsAll` gives FULL everywhere), then non-expired per-user
   * overrides replace the role result for that module.
   */
  async getAccessMap(userId: number): Promise<AccessMap> {
    const hit = this.cache.get(userId);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        roles: {
          select: {
            role: {
              select: {
                grantsAll: true,
                access: { select: { level: true, module: { select: { key: true } } } },
              },
            },
          },
        },
        access: {
          where: { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          select: { level: true, module: { select: { key: true } } },
        },
      },
    });

    const levels = new Map<string, AccessLevel>();
    const raise = (key: string, level: AccessLevel) => {
      if (RANK[level] > RANK[levels.get(key) ?? 'DENY']) levels.set(key, level);
    };

    for (const { role } of user?.roles ?? []) {
      if (role.grantsAll) for (const m of ALL_MODULES) raise(m.key, 'FULL');
      for (const a of role.access) raise(a.module.key, a.level);
    }
    for (const o of user?.access ?? []) levels.set(o.module.key, o.level);

    const value: AccessMap = {};
    for (const m of ALL_MODULES) {
      let level = levels.get(m.key) ?? 'DENY';
      // A toggle module is only ever Deny or Allow (stored as FULL).
      if (m.type === 'TOGGLE' && level === 'READ') level = 'DENY';
      if (level !== 'DENY') value[m.key] = level;
    }

    this.cache.set(userId, { at: Date.now(), value });
    return value;
  }

  /** Call after changing a user's roles or overrides, or a role's access. */
  invalidate(userId?: number): void {
    if (userId === undefined) this.cache.clear();
    else this.cache.delete(userId);
  }
}
