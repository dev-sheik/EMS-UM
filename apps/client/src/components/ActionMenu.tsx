import { useEffect, useId, useRef, useState } from 'react';
import type { RailAction } from './ActionRail';

/** A three-dots button for a panel header. It opens a small menu of actions and closes on a pick, a click outside or Escape. */
export function ActionMenu({ actions, label = 'More actions' }: Readonly<{ actions: RailAction[]; label?: string }>) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (actions.length === 0) return null;
  return (
    // A mouse opens the menu on hover; touch and keyboard still use a click. Escape and an outside click close it.
    <div
      ref={box}
      className="relative"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => setOpen((e.nativeEvent as PointerEvent).pointerType === 'mouse' ? true : !open)}
        className="flex h-[26px] w-[26px] items-center justify-center rounded border border-line bg-surface text-fg hover:border-brand-2"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        // The pt-1 (not a margin) keeps the pointer inside the menu while it crosses the gap below the button.
        <div className="absolute right-0 top-full z-40 pt-1">
          <div id={menuId} role="menu" className="flex w-max min-w-56 max-w-[calc(100vw-1.5rem)] flex-col gap-1 rounded-xl border border-line bg-tint p-1.5 shadow-md">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              role="menuitem"
              disabled={a.disabled}
              title={a.title}
              onClick={() => {
                setOpen(false);
                a.onClick();
              }}
              className="flex h-8 w-full items-center gap-2.5 rounded px-1.5 text-left text-xs font-medium text-tint-fg hover:bg-surface disabled:opacity-50"
            >
              <span className="shrink-0">{a.icon}</span>
              <span className="whitespace-nowrap">{a.label}</span>
            </button>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
