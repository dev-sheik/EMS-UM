import { useEffect, useRef, useState } from 'react';
import type { QpSetterOption } from '@ems/shared';

interface Props {
  id: string;
  setters: QpSetterOption[];
  value: number;
  onChange: (id: number) => void;
  className?: string;
}

const label = (s: QpSetterOption) =>
  `${s.name}${s.category === 'EXTERNAL' ? ' [External]' : ''}${s.designation ? `, ${s.designation}` : ''}${s.department ? ` (${s.department})` : ''}${
    s.qpSettingUg || s.qpSettingPg ? ` · QP ${[s.qpSettingUg && 'UG', s.qpSettingPg && 'PG'].filter(Boolean).join('/')}` : ''
  }`;

/** What shows when the pointer rests on a setter: who they are and what they handle. */
function Details({ s }: Readonly<{ s: QpSetterOption }>) {
  return (
    <>
      <div className="font-semibold uppercase">{s.designation || 'Staff'}</div>
      {s.department && <div>{s.category === 'EXTERNAL' ? 'Board of' : 'Department of'} {s.department}</div>}
      {s.institution && <div className="uppercase">{s.institution}</div>}
      {s.qualification && <div>Qualification : {s.qualification}</div>}
      {s.yearsOfExperience !== null && <div>Years of Experience : {s.yearsOfExperience}</div>}
      {s.handling && <div>Subjects Handling : {s.handling}</div>}
    </>
  );
}

/**
 * A drop-down for choosing the question paper setter. Resting the pointer (or keyboard focus) on a name shows that
 * person's details beside the list, which a plain select cannot do.
 */
export function SetterPicker({ id, setters, value, onChange, className = '' }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<{ setter: QpSetterOption; top: number; left: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const chosen = setters.find((s) => s.id === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const show = (setter: QpSetterOption, el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    // Beside the row when there is room, else under the list; always on screen.
    const left = Math.min(box.left + 24, Math.max(8, window.innerWidth - 440));
    const top = Math.min(box.bottom + 2, Math.max(8, window.innerHeight - 140));
    setHover({ setter, top, left });
  };
  const pick = (next: number) => {
    onChange(next);
    setOpen(false);
    setHover(null);
  };

  return (
    <div ref={root} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${className} flex items-center justify-between gap-2 text-left`}
      >
        <span className="min-w-0 truncate">{chosen ? label(chosen) : 'Choose…'}</span>
        <span aria-hidden="true" className="text-muted">▾</span>
      </button>
      {open && (
        <ul role="listbox" aria-labelledby={id} className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded border border-line bg-surface py-1 shadow-lg" onMouseLeave={() => setHover(null)}>
          <li role="option" aria-selected={value === 0}>
            <button type="button" className="block w-full px-2.5 py-1.5 text-left text-muted hover:bg-tint" onMouseEnter={() => setHover(null)} onClick={() => pick(0)}>
              Choose…
            </button>
          </li>
          {setters.map((s) => (
            <li key={s.id} role="option" aria-selected={s.id === value}>
              <button
                type="button"
                className={`block w-full px-2.5 py-1.5 text-left hover:bg-tint focus:bg-tint ${s.id === value ? 'bg-sel' : ''}`}
                onMouseEnter={(e) => show(s, e.currentTarget)}
                onFocus={(e) => show(s, e.currentTarget)}
                onBlur={() => setHover(null)}
                onClick={() => pick(s.id)}
              >
                {label(s)}
              </button>
            </li>
          ))}
          {setters.length === 0 && <li className="px-2.5 py-1.5 text-muted">No setters for this department.</li>}
        </ul>
      )}
      {open && hover && (
        <div
          role="tooltip"
          style={{ top: hover.top, left: hover.left }}
          className="pointer-events-none fixed z-50 max-w-[26rem] rounded border border-line bg-surface px-2.5 py-1.5 text-[12px] leading-snug text-fg shadow-lg"
        >
          <Details s={hover.setter} />
        </div>
      )}
    </div>
  );
}
