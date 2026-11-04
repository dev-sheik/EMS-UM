import type { ReactNode } from 'react';
import type { AccessLevel, ModuleKey } from '@ems/shared';
import { useAccess } from '../lib/access';

interface Props {
  module: ModuleKey;
  /** Minimum level needed; defaults to Read. Toggle modules should use FULL (Allow). */
  level?: AccessLevel;
  fallback?: ReactNode;
  children: ReactNode;
}

/** Renders children only when the user has the given access. For example hiding a Save button. */
export function Can({ module, level = 'READ', fallback = null, children }: Props) {
  const { can } = useAccess();
  return can(module, level) ? children : fallback;
}
