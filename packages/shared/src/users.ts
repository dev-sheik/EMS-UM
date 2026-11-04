import { z } from 'zod';
import { accessLevelSchema, type AccessLevel } from './access.js';
import { MODULE_BY_KEY } from './modules.js';

/* ---------- login restrictions ---------- */

export type RestrictionType = 'IP' | 'MAC' | 'SUBNET';

const MAC_PATTERN = /^[0-9a-f]{2}([:-]?[0-9a-f]{2}){5}$/i;

/** Works out what kind of address an entry is, or null when it is not valid. */
export function detectRestrictionType(value: string): RestrictionType | null {
  const v = value.trim();
  if (MAC_PATTERN.test(v)) return 'MAC';
  if (v.includes('/')) {
    return z.cidrv4().safeParse(v).success || z.cidrv6().safeParse(v).success ? 'SUBNET' : null;
  }
  return z.ipv4().safeParse(v).success || z.ipv6().safeParse(v).success ? 'IP' : null;
}

/** Lower-case, colon-separated MAC; other entries are only trimmed. */
export function normalizeRestriction(value: string): string {
  const v = value.trim();
  if (MAC_PATTERN.test(v)) {
    const hex = v.replace(/[:-]/g, '').toLowerCase();
    return hex.match(/.{2}/g)!.join(':');
  }
  return v;
}

/* ---------- save payloads ---------- */

const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date');

const overrideSchema = z.object({
  module: z.string(),
  level: accessLevelSchema,
  expiresAt: dateText.nullable(),
  reason: z.string().trim().max(250).nullable(),
});

const baseUserSchema = z.object({
  loginId: z
    .string()
    .trim()
    .min(3, 'Login ID needs at least 3 characters')
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, 'Use letters, numbers, dots, dashes and underscores only'),
  name: z.string().trim().min(1, 'Name is required').max(120),
  isActive: z.boolean(),
  commencesOn: dateText.nullable(),
  expiresOn: dateText.nullable(),
  loginRestricted: z.boolean(),
  mustChangePassword: z.boolean(),
  roleIds: z.array(z.number().int().positive()).max(50),
  restrictions: z.array(z.string().trim().min(1)).max(100),
  overrides: z.array(overrideSchema).max(200),
});

function checkRules(
  value: z.infer<typeof baseUserSchema>,
  ctx: z.RefinementCtx,
): void {
  if (value.commencesOn && value.expiresOn && value.expiresOn < value.commencesOn) {
    ctx.addIssue({ code: 'custom', path: ['expiresOn'], message: 'Expiry must not be before the start date' });
  }

  value.restrictions.forEach((entry, index) => {
    if (!detectRestrictionType(entry)) {
      ctx.addIssue({ code: 'custom', path: ['restrictions', index], message: `"${entry}" is not a valid IP address, subnet or MAC address` });
    }
  });
  const enforceable = value.restrictions.filter((entry) => {
    const type = detectRestrictionType(entry);
    return type === 'IP' || type === 'SUBNET';
  });
  if (value.loginRestricted && enforceable.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['restrictions'], message: 'Add at least one IP address or subnet, or allow sign-in from any address' });
  }

  const seen = new Set<string>();
  value.overrides.forEach((o, index) => {
    const mod = MODULE_BY_KEY.get(o.module);
    if (!mod) {
      ctx.addIssue({ code: 'custom', path: ['overrides', index, 'module'], message: `Unknown module "${o.module}"` });
      return;
    }
    if (seen.has(o.module)) {
      ctx.addIssue({ code: 'custom', path: ['overrides', index, 'module'], message: `${mod.name} appears twice` });
    }
    seen.add(o.module);
    if (mod.type === 'TOGGLE' && o.level === 'READ') {
      ctx.addIssue({ code: 'custom', path: ['overrides', index, 'level'], message: `${mod.name} can only be Allow or Deny` });
    }
  });
}

export const userCreateSchema = baseUserSchema
  .extend({ password: z.string().min(8, 'Password needs at least 8 characters').max(200) })
  .superRefine(checkRules);
export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const userUpdateSchema = baseUserSchema
  .extend({ password: z.string().min(8, 'Password needs at least 8 characters').max(200).optional() })
  .superRefine(checkRules);
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

/* ---------- screen payloads ---------- */

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'NOT_STARTED';

export interface UserListItem {
  id: number;
  loginId: string;
  name: string;
  status: UserStatus;
  roleNames: string[];
  lastLoginAt: string | null;
}

export interface RoleInfo {
  id: number;
  name: string;
  description: string | null;
  grantsAll: boolean;
  isSystem: boolean;
  /** Level per module key; modules not listed are DENY. */
  access: Record<string, AccessLevel>;
}

export interface UserDetail {
  id: number;
  loginId: string;
  name: string;
  isActive: boolean;
  commencesOn: string | null;
  expiresOn: string | null;
  loginRestricted: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  /** Changes whenever the user is saved; lets the form know when to reload. */
  updatedAt: string;
  roleIds: number[];
  restrictions: { type: RestrictionType; value: string }[];
  overrides: { module: string; level: AccessLevel; expiresAt: string | null; reason: string | null }[];
}

/** Everything the Users screen needs for its first view, in one response. */
export interface UsersScreen {
  users: UserListItem[];
  roles: RoleInfo[];
  /** Detail of the first (or requested) user, so the right panel needs no second call. */
  selected: UserDetail | null;
}
