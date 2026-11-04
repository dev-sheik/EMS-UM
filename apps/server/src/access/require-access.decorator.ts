import { CustomDecorator, SetMetadata } from '@nestjs/common';
import type { AccessLevel, LeveledModuleKey, ModuleKey, ToggleModuleKey } from '@ems/shared';

export const ACCESS_KEY = 'requiredAccess';

export interface RequiredAccess {
  module: ModuleKey;
  level: AccessLevel;
}

/**
 * Requires an access level on a module. Toggle modules take no level (Allow is checked as
 * FULL); leveled modules must say READ or FULL, so a Read-only user can never reach a
 * write endpoint. Routes without this decorator only need a signed-in user.
 */
export function RequireAccess(module: ToggleModuleKey): CustomDecorator<string>;
export function RequireAccess(
  module: LeveledModuleKey,
  level: Exclude<AccessLevel, 'DENY'>,
): CustomDecorator<string>;
export function RequireAccess(
  module: ModuleKey,
  level: AccessLevel = 'FULL',
): CustomDecorator<string> {
  return SetMetadata<string, RequiredAccess>(ACCESS_KEY, { module, level });
}
