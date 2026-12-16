import { useRef, useState } from 'react';
import type { SettingDef, SettingGroup, SettingValue } from '@ems/shared';
import { SectionBar } from '../../components/MasterDetail';
import { FieldError } from '../../components/FieldError';
import { toPngDataUrl } from '../../lib/image';

interface Props {
  group: SettingGroup;
  draft: Record<string, SettingValue>;
  onChange: (key: string, value: SettingValue) => void;
  /** Validation messages by setting key. */
  errors?: Record<string, string>;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

const buttonCls = 'rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg hover:bg-surface-2';

/** Shows the current picture with buttons to choose a new one or remove it. */
function ImageControl({ def, value, onChange }: { def: SettingDef; value: SettingValue; onChange: (v: SettingValue) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const src = typeof value === 'string' && value ? value : '';
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-32 items-center justify-center overflow-hidden rounded border border-line bg-surface-2">
          {src ? (
            <img src={src} alt={def.label} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted">No picture</span>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" className={buttonCls} onClick={() => input.current?.click()}>
            {src ? 'Change' : 'Upload'}
          </button>
          {src && (
            <button type="button" className={buttonCls} onClick={() => { setError(''); onChange(''); }}>
              Remove
            </button>
          )}
        </div>
        <input
          ref={input}
          id={def.key}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              onChange(await toPngDataUrl(file));
              setError('');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'That picture could not be used.');
            }
          }}
        />
      </div>
      {error && <p role="alert" className="mt-0.5 text-xs text-bad">{error}</p>}
    </div>
  );
}

/** A password box with a show/hide button. A saved password appears as dots and is replaced when you type. */
function PasswordControl({ def, value, onChange }: { def: SettingDef; value: SettingValue; onChange: (v: SettingValue) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <input
        id={def.key}
        type={shown ? 'text' : 'password'}
        autoComplete="new-password"
        className={inputCls}
        maxLength={def.maxLength ?? 100}
        value={String(value ?? '')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className={buttonCls} aria-pressed={shown} onClick={() => setShown(!shown)}>
        {shown ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}

function Control({ def, value, onChange }: { def: SettingDef; value: SettingValue; onChange: (v: SettingValue) => void }) {
  switch (def.type) {
    case 'password':
      return <PasswordControl def={def} value={value} onChange={onChange} />;
    case 'image':
      return <ImageControl def={def} value={value} onChange={onChange} />;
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
    case 'amount': {
      const whole = def.type === 'number';
      return (
        <input
          id={def.key}
          type="number"
          inputMode={whole ? 'numeric' : 'decimal'}
          step={whole ? '1' : '0.01'}
          min={whole ? def.min : 0}
          max={whole ? def.max : undefined}
          className={inputCls}
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => {
            if (e.target.value === '') return onChange(null);
            const n = Number(e.target.value);
            if (Number.isNaN(n)) return;
            // Typing a value above the maximum, a negative, or a fraction in a whole-number field is ignored.
            if (whole && (n !== Math.trunc(n) || (def.max !== undefined && n > def.max))) return;
            if (n < 0 && (!whole || (def.min ?? 0) >= 0)) return;
            onChange(n);
          }}
        />
      );
    }
    case 'date':
      return (
        <input id={def.key} type="date" className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      );
    default:
      if (def.multiline) {
        return (
          <textarea id={def.key} rows={4} className={inputCls} maxLength={def.maxLength ?? 1000} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
        );
      }
      return (
        <input id={def.key} type="text" className={inputCls} maxLength={def.maxLength ?? 200} value={String(value ?? '')}
          inputMode={def.numeric ? 'numeric' : undefined}
          // Digit-only fields drop anything else as it is typed or pasted.
          onChange={(e) => onChange(def.numeric ? e.target.value.replace(/\D/g, '') : e.target.value)} />
      );
  }
}

/** Draws a settings group straight from its definition in @ems/shared. */
export function FormFields({ group, draft, onChange, errors = {} }: Props) {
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
                <FieldError message={errors[def.key]} />
                {def.help && <p className="mt-0.5 text-xs text-muted">{def.help}</p>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
