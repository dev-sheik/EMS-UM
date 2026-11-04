import type {
  AccessLevel,
  UserCreateInput,
  UserDetail,
  UserUpdateInput,
} from '@ems/shared';

export interface OverrideState {
  level: AccessLevel;
  /** YYYY-MM-DD or empty for no expiry. */
  expiresAt: string;
  reason: string;
}

/** The editable copy of a user while the form is open. */
export interface FormState {
  loginId: string;
  name: string;
  isActive: boolean;
  commencesOn: string;
  expiresOn: string;
  loginRestricted: boolean;
  mustChangePassword: boolean;
  password: string;
  roleIds: number[];
  restrictions: string[];
  overrides: Record<string, OverrideState>;
}

export function emptyForm(): FormState {
  return {
    loginId: '',
    name: '',
    isActive: true,
    commencesOn: '',
    expiresOn: '',
    loginRestricted: false,
    mustChangePassword: false,
    password: '',
    roleIds: [],
    restrictions: [],
    overrides: {},
  };
}

export function fromDetail(d: UserDetail): FormState {
  return {
    loginId: d.loginId,
    name: d.name,
    isActive: d.isActive,
    commencesOn: d.commencesOn ?? '',
    expiresOn: d.expiresOn ?? '',
    loginRestricted: d.loginRestricted,
    mustChangePassword: d.mustChangePassword,
    password: '',
    roleIds: [...d.roleIds],
    restrictions: d.restrictions.map((r) => r.value),
    overrides: Object.fromEntries(
      d.overrides.map((o) => [o.module, { level: o.level, expiresAt: o.expiresAt ?? '', reason: o.reason ?? '' }]),
    ),
  };
}

export function toPayload(form: FormState, isNew: boolean): UserCreateInput | UserUpdateInput {
  const base = {
    loginId: form.loginId.trim(),
    name: form.name.trim(),
    isActive: form.isActive,
    commencesOn: form.commencesOn || null,
    expiresOn: form.expiresOn || null,
    loginRestricted: form.loginRestricted,
    mustChangePassword: form.mustChangePassword,
    roleIds: form.roleIds,
    restrictions: form.loginRestricted || form.restrictions.length ? form.restrictions : [],
    overrides: Object.entries(form.overrides).map(([module, o]) => ({
      module,
      level: o.level,
      expiresAt: o.expiresAt || null,
      reason: o.reason.trim() || null,
    })),
  };
  // A new user always needs a password; an existing one keeps theirs unless a new one is typed.
  return isNew || form.password ? { ...base, password: form.password } : base;
}
