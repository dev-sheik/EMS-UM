import type { ReactNode } from 'react';

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`overflow-hidden rounded border border-line bg-surface ${className}`}>{children}</section>;
}

/** Uppercase tinted title strip, as on every EMS screen. */
export function PanelHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line bg-tint px-3.5 py-2.5 text-[0.8rem] font-semibold uppercase tracking-wider text-tint-fg">
      <span>{title}</span>
      {aside}
    </div>
  );
}

/** Sub-heading bar (the "Basic information" strip). */
export function SectionBar({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line bg-tint px-3.5 py-2 font-semibold text-tint-fg">
      <span>{title}</span>
      {aside && <span className="text-xs font-normal opacity-80">{aside}</span>}
    </div>
  );
}
