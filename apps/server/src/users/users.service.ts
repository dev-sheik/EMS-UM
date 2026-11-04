import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import {
  MODULE_BY_KEY,
  detectRestrictionType,
  normalizeRestriction,
  type RoleInfo,
  type UserCreateInput,
  type UserDetail,
  type UserListItem,
  type UserStatus,
  type UsersScreen,
  type UserUpdateInput,
} from '@ems/shared';
import { AccessService } from '../access/access.service.js';
import { dayString, endOfDay, startOfDay } from '../common/dates.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const detailInclude = {
  roles: { select: { roleId: true } },
  restrictions: { orderBy: { id: 'asc' } },
  access: { include: { module: { select: { key: true } } } },
} satisfies Prisma.UserInclude;

type UserWithRelations = Prisma.UserGetPayload<{ include: typeof detailInclude }>;
type Tx = Prisma.TransactionClient;
type SaveInput = UserCreateInput | UserUpdateInput;

function statusOf(
  user: { isActive: boolean; commencesOn: Date | null; expiresOn: Date | null },
  now: Date,
): UserStatus {
  if (!user.isActive) return 'INACTIVE';
  if (user.commencesOn && user.commencesOn > now) return 'NOT_STARTED';
  if (user.expiresOn && user.expiresOn < now) return 'EXPIRED';
  return 'ACTIVE';
}

function toDetail(u: UserWithRelations): UserDetail {
  return {
    id: u.id,
    loginId: u.loginId,
    name: u.name,
    isActive: u.isActive,
    commencesOn: dayString(u.commencesOn),
    expiresOn: dayString(u.expiresOn),
    loginRestricted: u.loginRestricted,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    updatedAt: u.updatedAt.toISOString(),
    roleIds: u.roles.map((r) => r.roleId).sort((a, b) => a - b),
    restrictions: u.restrictions.map((r) => ({ type: r.type, value: r.value })),
    overrides: u.access
      .map((a) => ({
        module: a.module.key,
        level: a.level,
        expiresAt: dayString(a.expiresAt),
        reason: a.reason,
      }))
      .sort((a, b) => a.module.localeCompare(b.module)),
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /** One response for the screen's first view: the list, the roles and the first user's detail. */
  async screen(selectedId?: number): Promise<UsersScreen> {
    const now = new Date();
    const [users, roles] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { loginId: 'asc' },
        select: {
          id: true,
          loginId: true,
          name: true,
          isActive: true,
          commencesOn: true,
          expiresOn: true,
          lastLoginAt: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
      this.prisma.role.findMany({
        orderBy: { id: 'asc' },
        include: { access: { select: { level: true, module: { select: { key: true } } } } },
      }),
    ]);

    const list: UserListItem[] = users.map((u) => ({
      id: u.id,
      loginId: u.loginId,
      name: u.name,
      status: statusOf(u, now),
      roleNames: u.roles.map((r) => r.role.name).sort(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    }));
    const roleInfo: RoleInfo[] = roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      grantsAll: r.grantsAll,
      isSystem: r.isSystem,
      access: Object.fromEntries(r.access.map((a) => [a.module.key, a.level])),
    }));

    const id = selectedId ?? list[0]?.id;
    const selected = id === undefined ? null : await this.findDetail(id);
    return { users: list, roles: roleInfo, selected };
  }

  async detail(id: number): Promise<UserDetail> {
    const detail = await this.findDetail(id);
    if (!detail) throw new NotFoundException('User not found');
    return detail;
  }

  async create(input: UserCreateInput, actorId: number): Promise<UserDetail> {
    const passwordHash = await bcrypt.hash(input.password, 12);
    const now = new Date();

    const id = await this.run(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { ...this.accountData(input), passwordHash, passwordChangedAt: now },
        });
        await this.writeRelations(tx, created.id, input, actorId);
        await this.assertAdministratorRemains(tx);
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'USER_CREATED',
            entity: 'user',
            entityId: String(created.id),
            details: { loginId: input.loginId, roleIds: input.roleIds, overrides: input.overrides },
          },
        });
        return created.id;
      }),
    );
    this.access.invalidate(id);
    return this.detail(id);
  }

  async update(id: number, input: UserUpdateInput, actorId: number): Promise<UserDetail> {
    const passwordHash = input.password ? await bcrypt.hash(input.password, 12) : undefined;

    await this.run(() =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({ where: { id }, include: detailInclude });
        if (!existing) throw new NotFoundException('User not found');

        const before = toDetail(existing);
        const account = this.accountData(input);
        await tx.user.update({
          where: { id },
          data: {
            ...account,
            ...(passwordHash ? { passwordHash, passwordChangedAt: new Date() } : {}),
          },
        });
        await this.writeRelations(tx, id, input, actorId);
        await this.assertAdministratorRemains(tx);

        // Signing out everywhere makes a password change or a deactivation take effect at once.
        if (passwordHash || (existing.isActive && !input.isActive)) {
          await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
        }

        const fields = (['loginId', 'name', 'isActive', 'loginRestricted', 'mustChangePassword'] as const).filter(
          (k) => existing[k] !== input[k],
        );
        if (dayString(existing.commencesOn) !== input.commencesOn) fields.push('commencesOn' as never);
        if (dayString(existing.expiresOn) !== input.expiresOn) fields.push('expiresOn' as never);
        const sortedIds = [...input.roleIds].sort((a, b) => a - b);
        const sameRoles = JSON.stringify(before.roleIds) === JSON.stringify(sortedIds);
        const afterOverrides = [...input.overrides].sort((a, b) => a.module.localeCompare(b.module));
        const sameOverrides = JSON.stringify(before.overrides) === JSON.stringify(afterOverrides);

        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'USER_UPDATED',
            entity: 'user',
            entityId: String(id),
            details: {
              fields,
              passwordChanged: Boolean(passwordHash),
              ...(sameRoles ? {} : { roleIds: { before: before.roleIds, after: sortedIds } }),
              ...(sameOverrides ? {} : { overrides: { before: before.overrides, after: afterOverrides } }),
              restrictionsChanged:
                JSON.stringify(before.restrictions.map((r) => r.value)) !==
                JSON.stringify(input.restrictions.map(normalizeRestriction)),
            },
          },
        });
      }),
    );
    this.access.invalidate(id);
    return this.detail(id);
  }

  /* ---------- helpers ---------- */

  private async findDetail(id: number): Promise<UserDetail | null> {
    const user = await this.prisma.user.findUnique({ where: { id }, include: detailInclude });
    return user ? toDetail(user) : null;
  }

  private accountData(input: SaveInput) {
    return {
      loginId: input.loginId,
      name: input.name,
      isActive: input.isActive,
      commencesOn: input.commencesOn ? startOfDay(input.commencesOn) : null,
      expiresOn: input.expiresOn ? endOfDay(input.expiresOn) : null,
      loginRestricted: input.loginRestricted,
      mustChangePassword: input.mustChangePassword,
    };
  }

  /** Replaces the user's roles, restrictions and overrides with exactly what was sent. */
  private async writeRelations(tx: Tx, userId: number, input: SaveInput, actorId: number) {
    const roleIds = [...new Set(input.roleIds)];
    if (roleIds.length) {
      const found = await tx.role.count({ where: { id: { in: roleIds } } });
      if (found !== roleIds.length) throw new BadRequestException('One of the selected roles does not exist');
    }

    const moduleKeys = input.overrides.map((o) => o.module);
    const modules = moduleKeys.length
      ? await tx.module.findMany({ where: { key: { in: moduleKeys } }, select: { id: true, key: true } })
      : [];
    const moduleId = new Map(modules.map((m) => [m.key, m.id]));
    for (const o of input.overrides) {
      if (!moduleId.has(o.module) || !MODULE_BY_KEY.has(o.module)) {
        throw new BadRequestException(`Unknown module "${o.module}"`);
      }
    }

    await tx.userRole.deleteMany({ where: { userId } });
    await tx.loginRestriction.deleteMany({ where: { userId } });
    await tx.userAccess.deleteMany({ where: { userId } });

    if (roleIds.length) await tx.userRole.createMany({ data: roleIds.map((roleId) => ({ userId, roleId })) });
    const restrictions = [...new Set(input.restrictions.map(normalizeRestriction))];
    if (restrictions.length) {
      await tx.loginRestriction.createMany({
        data: restrictions.map((value) => ({ userId, value, type: detectRestrictionType(value)! })),
      });
    }
    if (input.overrides.length) {
      await tx.userAccess.createMany({
        data: input.overrides.map((o) => ({
          userId,
          moduleId: moduleId.get(o.module)!,
          level: o.level,
          expiresAt: o.expiresAt ? endOfDay(o.expiresAt) : null,
          reason: o.reason || null,
          createdById: actorId,
        })),
      });
    }
  }

  /** Someone must always be able to manage users: keep at least one active Super Administrator. */
  private async assertAdministratorRemains(tx: Tx) {
    const now = new Date();
    const count = await tx.user.count({
      where: {
        isActive: true,
        roles: { some: { role: { grantsAll: true } } },
        AND: [
          { OR: [{ expiresOn: null }, { expiresOn: { gt: now } }] },
          { OR: [{ commencesOn: null }, { commencesOn: { lte: now } }] },
        ],
      },
    });
    if (count === 0) {
      throw new ConflictException('At least one active Super Administrator is required.');
    }
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('That login ID is already in use.');
      }
      throw error;
    }
  }
}
