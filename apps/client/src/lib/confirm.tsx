import { useEffect, useRef, useState } from 'react';

interface Options {
  /** The label of the confirming button. Default "OK". */
  confirmLabel?: string;
  /** Style the confirming button as a destructive action. */
  danger?: boolean;
}
interface Pending extends Options {
  message: string;
  resolve: (ok: boolean) => void;
}

let show: ((p: Pending) => void) | null = null;

/**
 * Asks the user to confirm, in the application's own dialog instead of the browser's. Resolves true on OK and false on
 * Cancel, Escape or a click outside. Use it as `if (!(await askConfirm('…'))) return;`.
 * `<ConfirmHost />` must be mounted once (it is, in App).
 */
export function askConfirm(message: string, options: Options = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (show === null) {
      resolve(false);
      return;
    }
    show({ message, ...options, resolve });
  });
}

export function ConfirmHost() {
  const [queue, setQueue] = useState<Pending[]>([]);
  const okRef = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    show = (p) => setQueue((q) => [...q, p]);
    return () => {
      show = null;
    };
  }, []);
  useEffect(() => {
    if (current) okRef.current?.focus();
  }, [current]);

  if (!current) return null;
  const close = (ok: boolean) => {
    current.resolve(ok);
    setQueue((q) => q.slice(1));
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[18vh] print:hidden"
      onMouseDown={(e) => e.target === e.currentTarget && close(false)}
      onKeyDown={(e) => e.key === 'Escape' && close(false)}
    >
      <div role="alertdialog" aria-modal="true" aria-label="Confirm" className="w-full max-w-md rounded-lg border border-line bg-surface p-5 shadow-xl">
        <p className="text-[14px] leading-relaxed text-fg">{current.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => close(false)} className="rounded border border-line bg-surface px-4 py-1.5 text-xs font-medium text-fg hover:bg-tint">
            Cancel
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={() => close(true)}
            className={`rounded border px-4 py-1.5 text-xs font-medium ${current.danger ? 'border-bad bg-bad text-white' : 'border-brand bg-brand text-brand-fg hover:bg-brand-2'}`}
          >
            {current.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}
