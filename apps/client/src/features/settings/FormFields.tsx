import type { SettingDef, SettingGroup, SettingValue } from '@ems/shared';
import { SectionBar } from '../../components/MasterDetail';

interface Props {
  group: SettingGroup;
  draft: Record<string, SettingValue>;
  onChange: (key: string, value: SettingValue) => void;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

function Control({ def, value, onChange }: { def: SettingDef; value: SettingValue; onChange: (v: SettingValue) => void }) {
  switch (def.type) {
    case 'boolean':
      return (
        <div className="inline-flex items-center gap-2.5">
          <button
            id={def.key}
            type="button"
            role="switch"
            aria-checked={value === true}
            aria-label={def.label}
            onClick={() => onChange(!(value === true))}
            className="relative h-[22px] w-[38px] rounded-full border border-line bg-surface-2 p-0 aria-checked:border-brand aria-checked:bg-brand"
          >
            <span
              className={`absolute left-0.5 top-0.5 size-4 rounded-full transition-transform motion-reduce:transition-none ${
                value === true ? 'translate-x-4 bg-brand-fg' : 'bg-muted'
              }`}
            />
          </button>
          <span className="text-[13px] text-muted">{value === true ? 'On' : 'Off'}</span>
        </div>
      );
    case 'select':
      return (
        <select id={def.key} className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          {def.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'number':
    case 'amount':
      return (
        <input
          id={def.key}
          type="number"
          inputMode="decimal"
          step={def.type === 'amount' ? '0.01' : '1'}
          className={inputCls}
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
    case 'date':
      return (
        <input id={def.key} type="date" className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      );
    default:
      return (
        <input id={def.key} type="text" className={inputCls} maxLength={def.maxLength ?? 200} value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)} />
      );
  }
}

/** Draws a settings group straight from its definition in @ems/shared. */
export function FormFields({ group, draft, onChange }: Props) {
  return (
    <>
      {group.sections.map((section, index) => (
        <div key={section.title ?? index}>
          {section.title && <SectionBar>{section.title}</SectionBar>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-5 gap-y-3 px-3.5 py-3">
            {section.fields.map((def) => (
              <div key={def.key}>
                <label htmlFor={def.key} className="mb-0.5 block text-xs text-muted">
                  {def.label}
                </label>
                <Control def={def} value={draft[def.key] ?? null} onChange={(v) => onChange(def.key, v)} />
                {def.help && <p className="mt-0.5 text-xs text-muted">{def.help}</p>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
