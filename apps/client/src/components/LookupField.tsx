import { useState } from 'react';
import type { LookupOption } from '@ems/shared';
import { errorLines } from '../lib/errors';

interface Props {
  id: string;
  label: string;
  options: LookupOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  /** Saves a new value and resolves to it. Left out, the list is choose-only (no "+" button). */
  onAdd?: (name: string) => Promise<LookupOption>;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

/** A drop-down, with a "+" button next to it for adding a new value to the list when `onAdd` is given. */
export function LookupField({ id, label, options, value, onChange, onAdd }: Props) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setAdding(false);
    setName('');
    setProblem('');
  };

  const submit = async () => {
    if (!onAdd) return;
    if (!name.trim()) {
      setProblem('Enter a name');
      return;
    }
    setBusy(true);
    try {
      const option = await onAdd(name.trim());
      onChange(option.id);
      close();
    } catch (error) {
      setProblem(errorLines(error)[0] ?? 'Could not add it');
    } finally {
      setBusy(false);
    }
  };

  const small = 'rounded border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50';

  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      <div className="flex gap-1.5">
        <select id={id} className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Select…</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        {onAdd && (
        <button
          type="button"
          aria-label={`Add a new ${label.toLowerCase()}`}
          title={`Add a new ${label.toLowerCase()}`}
          onClick={() => setAdding(true)}
          className={`${small} border-line bg-surface text-fg hover:border-brand-2`}
        >
          +
        </button>
        )}
      </div>
      {onAdd && adding && (
        <div className="mt-1.5 flex flex-wrap items-start gap-1.5">
          <input
            autoFocus
            aria-label={`New ${label.toLowerCase()} name`}
            className={`${inputCls} min-w-0 flex-1`}
            maxLength={120}
            value={name}
            placeholder={`New ${label.toLowerCase()}`}
            onChange={(e) => {
              setName(e.target.value);
              setProblem('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void submit();
              }
              if (e.key === 'Escape') close();
            }}
          />
          <button type="button" disabled={busy} onClick={() => void submit()} className={`${small} border-brand bg-brand text-brand-fg`}>
            {busy ? 'Adding…' : 'Add'}
          </button>
          <button type="button" disabled={busy} onClick={close} className={`${small} border-line bg-surface text-fg`}>
            Cancel
          </button>
          {problem && <p role="alert" className="w-full text-xs text-bad">{problem}</p>}
        </div>
      )}
    </div>
  );
}
