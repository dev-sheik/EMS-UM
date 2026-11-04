import { useMemo } from 'react';
import { hasAccess, type AccessLevel, type ModuleKey } from '@ems/shared';
import { useAppSelector } from '../store';

/** Reads the signed-in user's access map. Used to show or hide UI; the server enforces access. */
export function useAccess() {
  const access = useAppSelector((state) => state.auth.user?.access);

  return useMemo(
    () => ({
      level: (module: ModuleKey): AccessLevel => access?.[module] ?? 'DENY',
      can: (module: ModuleKey, level: AccessLevel = 'READ') => hasAccess(access?.[module], level),
    }),
    [access],
  );
}
