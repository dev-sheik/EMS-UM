import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'default' | 'primary' | 'danger';
const styles: Record<Variant, string> = {
  default: 'border-line bg-surface text-fg hover:bg-tint',
  primary: 'border-brand bg-brand text-brand-fg hover:bg-brand-2',
  danger: 'border-line bg-surface text-bad hover:bg-bad-bg',
};

export function Button({ variant = 'default', className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...rest}
      className={cn('rounded border px-3 py-1.5 font-medium disabled:cursor-not-allowed disabled:opacity-50', styles[variant], className)}
    />
  );
}
