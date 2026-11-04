import { z } from 'zod';

/** Ordered access levels: DENY < READ < FULL. */
export const ACCESS_LEVELS = ['DENY', 'READ', 'FULL'] as const;
export const accessLevelSchema = z.enum(ACCESS_LEVELS);
export type AccessLevel = z.infer<typeof accessLevelSchema>;

/**
 * LEVELED modules store DENY / READ / FULL.
 * TOGGLE modules store only DENY / ALLOW; ALLOW is stored as FULL.
 */
export const MODULE_TYPES = ['LEVELED', 'TOGGLE'] as const;
export type ModuleType = (typeof MODULE_TYPES)[number];

const rank: Record<AccessLevel, number> = { DENY: 0, READ: 1, FULL: 2 };

/** True when `actual` satisfies the `required` level. */
export function hasAccess(actual: AccessLevel | undefined, required: AccessLevel): boolean {
  return rank[actual ?? 'DENY'] >= rank[required];
}
