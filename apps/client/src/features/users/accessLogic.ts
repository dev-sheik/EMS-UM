import type { AccessLevel, CatalogModule, RoleInfo } from '@ems/shared';

const RANK: Record<AccessLevel, number> = { DENY: 0, READ: 1, FULL: 2 };

/** The level the selected roles give for a module: the highest across them. */
export function baseLevel(roles: RoleInfo[], roleIds: number[], mod: CatalogModule): AccessLevel {
  let best: AccessLevel = 'DENY';
  for (const role of roles) {
    if (!roleIds.includes(role.id)) continue;
    const level: AccessLevel = role.grantsAll ? 'FULL' : (role.access[mod.key] ?? 'DENY');
    if (RANK[level] > RANK[best]) best = level;
  }
  // A toggle module is only ever Deny or Allow.
  return mod.type === 'TOGGLE' && best === 'READ' ? 'DENY' : best;
}

/** Names of the selected roles that give the base level, for the "From role" column. */
export function viaRoles(roles: RoleInfo[], roleIds: number[], mod: CatalogModule): string {
  const base = baseLevel(roles, roleIds, mod);
  if (base === 'DENY') return roleIds.length ? 'no role grants this' : 'no roles selected';
  return roles
    .filter((r) => roleIds.includes(r.id) && (r.grantsAll ? 'FULL' : (r.access[mod.key] ?? 'DENY')) === base)
    .map((r) => r.name)
    .join(', ');
}
