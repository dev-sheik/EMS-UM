import { useEffect, useRef, useState } from 'react';
import {
  PALETTES,
  loadAppearance,
  saveAppearance,
  type Appearance,
  type ThemeMode,
} from '../../lib/appearance';

const MODES: { id: ThemeMode; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

/** Lets each user pick a colour palette and light or dark mode. Stored in their browser. */
export function AppearanceMenu() {
  const [open, setOpen] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(loadAppearance);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  const update = (change: Partial<Appearance>) => {
    const next = { ...appearance, ...change };
    setAppearance(next);
    saveAppearance(next);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
        className="rounded border border-brand-fg/45 px-2.5 py-1 hover:bg-white/10"
      >
        Appearance
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded border border-line bg-surface p-3 text-fg shadow-xl">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Colours</p>
          <div className="flex flex-col gap-1.5">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={appearance.palette === p.id}
                onClick={() => update({ palette: p.id })}
                className="flex items-center gap-2.5 rounded border border-line bg-surface-2 px-2 py-1.5 text-left aria-pressed:border-accent aria-pressed:ring-1 aria-pressed:ring-accent"
              >
                <span className="flex h-[18px] w-[34px] overflow-hidden rounded-sm border border-line">
                  <i className="flex-1" style={{ background: p.brand }} />
                  <i className="flex-1" style={{ background: p.accent }} />
                </span>
                {p.name}
              </button>
            ))}
          </div>

          <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wider text-muted">Mode</p>
          <div role="group" aria-label="Light or dark" className="flex overflow-hidden rounded border border-line">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={appearance.mode === m.id}
                onClick={() => update({ mode: m.id })}
                className="flex-1 border-l border-line bg-surface px-2 py-1 first:border-l-0 aria-pressed:bg-brand aria-pressed:text-brand-fg"
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
