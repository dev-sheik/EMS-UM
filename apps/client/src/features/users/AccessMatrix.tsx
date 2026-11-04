import { Fragment, useState } from 'react';
import { ALL_MODULES, MENUS, type AccessLevel, type CatalogModule, type RoleInfo } from '@ems/shared';
import { baseLevel, viaRoles } from './accessLogic';
import type { OverrideState } from './formState';

interface Props {
  roles: RoleInfo[];
  roleIds: number[];
  overrides: Record<string, OverrideState>;
  onChange: (overrides: Record<string, OverrideState>) => void;
}

const inputCls = 'rounded border border-line bg-surface px-2 py-1 text-[12.5px]';

function LevelButtons({
  mod,
  value,
  onPick,
}: {
  mod: CatalogModule;
  value: AccessLevel;
  onPick: (level: AccessLevel) => void;
}) {
  const options: { level: AccessLevel; label: string }[] =
    mod.type === 'TOGGLE'
      ? [
          { level: 'DENY', label: 'Deny' },
          { level: 'FULL', label: 'Allow' },
        ]
      : [
          { level: 'DENY', label: 'None' },
          { level: 'READ', label: 'Read' },
          { level: 'FULL', label: 'Full' },
        ];
  return (
    <div role="group" aria-label={`${mod.name} access`} className="inline-flex overflow-hidden rounded border border-line">
      {options.map((o) => (
        <button
          key={o.level}
          type="button"
          aria-pressed={value === o.level}
          onClick={() => onPick(o.level)}
          className={`border-l border-line bg-surface px-2.5 py-0.5 text-[12.5px] first:border-l-0 aria-pressed:text-brand-fg ${
            o.level === 'DENY' ? 'aria-pressed:bg-bad' : 'aria-pressed:bg-brand'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Access per module for one user. The level comes from the selected roles; picking a different
 * level makes a per-user override, which can have an expiry date and a reason.
 */
export function AccessMatrix({ roles, roleIds, overrides, onChange }: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({ setup: true });

  const set = (mod: CatalogModule, level: AccessLevel) => {
    const next = { ...overrides };
    if (level === baseLevel(roles, roleIds, mod)) delete next[mod.key];
    else next[mod.key] = { level, expiresAt: next[mod.key]?.expiresAt ?? '', reason: next[mod.key]?.reason ?? '' };
    onChange(next);
  };

  const setAll = (menuKey: string, level: AccessLevel) => {
    const next = { ...overrides };
    for (const mod of ALL_MODULES.filter((m) => m.menuKey === menuKey)) {
      // Read cannot apply to a toggle module, so those become Deny.
      const want: AccessLevel = level === 'READ' && mod.type === 'TOGGLE' ? 'DENY' : level;
      if (want === baseLevel(roles, roleIds, mod)) delete next[mod.key];
      else next[mod.key] = { level: want, expiresAt: '', reason: '' };
    }
    onChange(next);
  };

  const patch = (key: string, change: Partial<OverrideState>) => {
    const current = overrides[key];
    if (current) onChange({ ...overrides, [key]: { ...current, ...change } });
  };

  const reset = (key: string) => {
    const next = { ...overrides };
    delete next[key];
    onChange(next);
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] border-collapse">
        <thead>
          <tr className="text-left text-xs text-fg">
            <th className="border-b border-line px-2.5 py-1.5 font-bold">Module</th>
            <th className="border-b border-line px-2.5 py-1.5 font-bold">Type</th>
            <th className="border-b border-line px-2.5 py-1.5 font-bold">From role</th>
            <th className="border-b border-line px-2.5 py-1.5 font-bold">Access</th>
            <th className="border-b border-line px-2.5 py-1.5" />
          </tr>
        </thead>
        <tbody>
          {MENUS.map((menu) => {
            const mods = ALL_MODULES.filter((m) => m.menuKey === menu.key);
            const visible = mods.filter((m) => (overrides[m.key]?.level ?? baseLevel(roles, roleIds, m)) !== 'DENY').length;
            const isOpen = open[menu.key];
            return (
              <Fragment key={menu.key}>
                <tr className="bg-surface-2 font-semibold">
                  <td colSpan={3} className="border-b border-line px-2.5 py-1.5">
                    <button
                      type="button"
                      aria-expanded={!!isOpen}
                      onClick={() => setOpen({ ...open, [menu.key]: !isOpen })}
                      className="inline-flex items-center gap-2 font-semibold"
                    >
                      <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                      {menu.name}
                      <span className="text-xs font-normal text-muted">
                        {visible} of {mods.length} visible
                      </span>
                    </button>
                  </td>
                  <td colSpan={2} className="border-b border-line px-2.5 py-1.5 font-normal">
                    <span className="mr-1 text-xs text-muted">Set all:</span>
                    {(['DENY', 'READ', 'FULL'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setAll(menu.key, level)}
                        className="mr-1 rounded border border-line bg-surface px-2 py-0.5 text-xs hover:border-brand-2"
                      >
                        {level === 'DENY' ? 'Deny' : level === 'READ' ? 'Read' : 'Full'}
                      </button>
                    ))}
                  </td>
                </tr>
                {isOpen &&
                  mods.map((mod) => {
                    const base = baseLevel(roles, roleIds, mod);
                    const override = overrides[mod.key];
                    const effective = override?.level ?? base;
                    return (
                      <Fragment key={mod.key}>
                        <tr>
                          <td className="border-b border-line px-2.5 py-1">
                            {mod.name}
                          </td>
                          <td className="border-b border-line px-2.5 py-1 text-xs text-muted">
                            {mod.type === 'TOGGLE' ? 'Allow / Deny' : 'None / Read / Full'}
                          </td>
                          <td className="border-b border-line px-2.5 py-1 text-[12.5px] text-muted">
                            {viaRoles(roles, roleIds, mod)}
                          </td>
                          <td className="border-b border-line px-2.5 py-1">
                            <LevelButtons mod={mod} value={effective} onPick={(l) => set(mod, l)} />
                          </td>
                          <td className="border-b border-line px-2.5 py-1 text-right">
                            {override && (
                              <>
                                <span className="rounded-full bg-warn-bg px-2 text-[11.5px] text-warn">Override</span>{' '}
                                <button
                                  type="button"
                                  onClick={() => reset(mod.key)}
                                  className="text-xs text-brand-2 underline"
                                >
                                  reset
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                        {override && (
                          <tr className="bg-warn-bg/40">
                            <td colSpan={5} className="border-b border-line px-2.5 py-1.5 text-[12.5px]">
                              <label className="mr-3 inline-flex items-center gap-1.5">
                                Until
                                <input
                                  type="date"
                                  value={override.expiresAt}
                                  onChange={(e) => patch(mod.key, { expiresAt: e.target.value })}
                                  className={inputCls}
                                />
                              </label>
                              <label className="inline-flex items-center gap-1.5">
                                Reason
                                <input
                                  type="text"
                                  value={override.reason}
                                  maxLength={250}
                                  onChange={(e) => patch(mod.key, { reason: e.target.value })}
                                  className={`${inputCls} w-72 max-w-full`}
                                />
                              </label>
                              <span className="ml-3 text-muted">The role gives {base === 'DENY' ? 'no access' : base.toLowerCase()}.</span>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
