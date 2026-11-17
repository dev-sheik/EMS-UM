import type { ReactNode } from 'react';

/** One button of the side panel. Pages build a list of these; adding a feature is adding an entry. */
export interface RailAction {
  key: string;
  /** Shown when the panel opens, and read out by screen readers. */
  label: string;
  /** A 20px icon; the ones below fit, or pass your own. */
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Tooltip; defaults to the label. */
  title?: string;
}

const svg = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

/** Arrow into a tray: bring data in (Excel import). */
export const ImportIcon = (
  <svg {...svg}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

/** Arrow out of a tray: send data out (Excel export). */
export const ExportIcon = (
  <svg {...svg}>
    <path d="M12 15V3" />
    <path d="m7 8 5-5 5 5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

/** Two arrows passing over: move records to another year or course (migration). */
export const MigrateIcon = (
  <svg {...svg}>
    <path d="M4 8h13" />
    <path d="m13 4 4 4-4 4" />
    <path d="M20 16H7" />
    <path d="m11 12-4 4 4 4" />
  </svg>
);

/** Sheets stacked: export everything, not only what is on screen. */
export const ExportAllIcon = (
  <svg {...svg}>
    <rect x="8" y="3" width="12" height="14" rx="2" />
    <path d="M4 7v11a3 3 0 0 0 3 3h9" />
    <path d="M12 8h4M12 12h4" />
  </svg>
);

/** A hash sign: numbering (register numbers). */
export const NumberIcon = (
  <svg {...svg}>
    <path d="M5 9h15M4 15h15" />
    <path d="m10 4-2 16M16 4l-2 16" />
  </svg>
);

/**
 * A slim panel on the left edge of a screen. It shows only icons; resting the pointer on it (or tabbing into it) opens it
 * to show what each button does. Hidden when there is nothing to show.
 */
export function ActionRail({ actions, label = 'Tools' }: Readonly<{ actions: RailAction[]; label?: string }>) {
  if (actions.length === 0) return null;
  return (
    <nav
      aria-label={label}
      className="group/rail fixed left-0 top-[190px] z-30 flex w-11 flex-col gap-1 overflow-hidden rounded-r-xl border border-l-0 border-line bg-tint p-1.5 shadow-md transition-[width] duration-200 hover:w-56 focus-within:w-56 motion-reduce:transition-none"
    >
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          title={a.title ?? a.label}
          aria-label={a.label}
          disabled={a.disabled}
          onClick={a.onClick}
          className="flex h-8 w-full items-center gap-2.5 rounded px-1.5 text-tint-fg hover:bg-surface disabled:opacity-50"
        >
          <span className="shrink-0">{a.icon}</span>
          <span className="whitespace-nowrap text-xs font-medium opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100">
            {a.label}
          </span>
        </button>
      ))}
    </nav>
  );
}
