import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded border border-line bg-surface px-3 py-2 text-fg placeholder:text-muted focus:border-brand-2';

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`grid gap-1 text-xs text-muted ${className}`}>
      {label}
      {children}
    </label>
  );
}
