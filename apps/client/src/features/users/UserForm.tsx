import { useState } from 'react';
import { detectRestrictionType, normalizeRestriction, type RoleInfo } from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { SectionBar } from '../../components/MasterDetail';
import { AccessMatrix } from './AccessMatrix';
import type { FormState } from './formState';

interface Props {
  form: FormState;
  /** Validation messages from the last save, by field name. */
  fieldErrors: Record<string, string>;
  onChange: (next: FormState) => void;
  roles: RoleInfo[];
  isNew: boolean;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

function Field({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

const grid = 'grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-x-5 gap-y-3 px-3.5 py-3';

export function UserForm({ form, fieldErrors, onChange, roles, isNew }: Props) {
  const [address, setAddress] = useState('');
  const [addressError, setAddressError] = useState('');
  const set = (change: Partial<FormState>) => onChange({ ...form, ...change });

  const addAddress = () => {
    const value = normalizeRestriction(address);
    if (!value) return;
    if (!detectRestrictionType(value)) {
      setAddressError('Enter an IP address, a subnet such as 192.168.10.0/24, or a MAC address.');
      return;
    }
    if (!form.restrictions.includes(value)) set({ restrictions: [...form.restrictions, value] });
    setAddress('');
    setAddressError('');
  };

  const toggleRole = (id: number, on: boolean) =>
    set({ roleIds: on ? [...form.roleIds, id] : form.roleIds.filter((r) => r !== id) });

  return (
    <>
      <SectionBar>Account</SectionBar>
      <div className={grid}>
        <Field label="Login ID" htmlFor="u-login" error={fieldErrors.loginId}>
          <input id="u-login" aria-invalid={!!fieldErrors.loginId} className={inputCls} value={form.loginId} autoComplete="off"
            onChange={(e) => set({ loginId: e.target.value })} />
        </Field>
        <Field label="Name" htmlFor="u-name" error={fieldErrors.name}>
          <input id="u-name" aria-invalid={!!fieldErrors.name} className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Commences on" htmlFor="u-from" error={fieldErrors.commencesOn}>
          <input id="u-from" aria-invalid={!!fieldErrors.commencesOn} type="date" className={inputCls} value={form.commencesOn}
            onChange={(e) => set({ commencesOn: e.target.value })} />
        </Field>
        <Field label="Expires on (optional)" htmlFor="u-to" error={fieldErrors.expiresOn}>
          <input id="u-to" aria-invalid={!!fieldErrors.expiresOn} type="date" className={inputCls} value={form.expiresOn}
            onChange={(e) => set({ expiresOn: e.target.value })} />
        </Field>
        <Field label={isNew ? 'Password' : 'New password'} htmlFor="u-pw" error={fieldErrors.password}>
          <input id="u-pw" aria-invalid={!!fieldErrors.password} type="password" autoComplete="new-password" className={inputCls} value={form.password}
            placeholder={isNew ? 'At least 8 characters' : 'Leave blank to keep the current one'}
            onChange={(e) => set({ password: e.target.value })} />
        </Field>
        <div className="flex flex-col justify-end gap-1.5 pb-1">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
            Active
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.mustChangePassword}
              onChange={(e) => set({ mustChangePassword: e.target.checked })} />
            Must change password at next sign-in
          </label>
        </div>
      </div>

      <SectionBar>Login restrictions</SectionBar>
      <div className="px-3.5 py-3">
        <div className="flex flex-wrap gap-x-6 gap-y-1.5">
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="restrict" checked={!form.loginRestricted} onChange={() => set({ loginRestricted: false })} />
            Allow sign-in from any address
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="restrict" checked={form.loginRestricted} onChange={() => set({ loginRestricted: true })} />
            Only from these addresses
          </label>
        </div>
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {form.restrictions.map((value) => {
            const type = detectRestrictionType(value);
            return (
              <li key={value} className="inline-flex items-center gap-1.5 rounded border border-line bg-surface-2 py-0.5 pl-2 pr-1 font-mono text-[12.5px]">
                {value}
                {type === 'MAC' && <span className="font-sans text-[11px] text-muted">(not enforced)</span>}
                <button type="button" aria-label={`Remove ${value}`} className="px-1 text-muted hover:text-fg"
                  onClick={() => set({ restrictions: form.restrictions.filter((v) => v !== value) })}>
                  ×
                </button>
              </li>
            );
          })}
          {form.restrictions.length === 0 && <li className="text-[12.5px] text-muted">No addresses listed.</li>}
        </ul>
        <div className="mt-2.5 flex flex-wrap items-end gap-2">
          <div className="min-w-60">
            <Field label="Add an IP address or subnet (for example 192.168.10.0/24)" htmlFor="u-addr">
              <input id="u-addr" className={inputCls} value={address}
                onChange={(e) => { setAddress(e.target.value); setAddressError(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addAddress(); } }} />
            </Field>
          </div>
          <button type="button" onClick={addAddress} className="rounded border border-line bg-surface px-3 py-1.5 hover:border-brand-2">
            Add
          </button>
        </div>
        {addressError && <p role="alert" className="mt-1.5 text-[12.5px] text-bad">{addressError}</p>}
        <FieldError message={fieldErrors.restrictions} />
        <p className="mt-2.5 rounded bg-warn-bg px-3 py-2 text-[12.5px] text-warn">
          The address is checked when the user signs in. MAC addresses can be recorded but are not enforced, because
          the server cannot see them on a network. Be careful when restricting an administrator: a wrong address
          locks them out.
        </p>
      </div>

      <SectionBar>Roles</SectionBar>
      <div className="px-3.5 py-3">
        <div className="flex flex-wrap gap-x-6 gap-y-1.5">
          {roles.map((role) => (
            <label key={role.id} className="inline-flex items-center gap-2" title={role.description ?? undefined}>
              <input type="checkbox" checked={form.roleIds.includes(role.id)} onChange={(e) => toggleRole(role.id, e.target.checked)} />
              {role.name}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">
          A role is a reusable set of access levels. Where a user has several roles, the highest level applies.
        </p>
        <FieldError message={fieldErrors.roleIds} />
      </div>

      <SectionBar aside="Picking a different level makes an override that replaces the role level">
        Module access
      </SectionBar>
      <div className="py-2">
        <AccessMatrix roles={roles} roleIds={form.roleIds} overrides={form.overrides}
          onChange={(overrides) => set({ overrides })} />
        <div className="px-3.5"><FieldError message={fieldErrors.overrides} /></div>
      </div>
    </>
  );
}
