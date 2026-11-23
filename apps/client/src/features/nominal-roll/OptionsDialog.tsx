import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { NominalRollOptions } from '@ems/shared';
import { errorLines } from '../../lib/errors';
import { nominalRollApi } from './api';

interface Props {
  options: NominalRollOptions;
  canEdit: boolean;
  onClose: () => void;
  /** Further tools shown under the options (the Excel upload of arrears). */
  children?: ReactNode;
}

/** Nominal roll options: the registration rules, the same ones as Setup → Exam Settings → Registration. */
export function OptionsDialog({ options, canEdit, onClose, children }: Readonly<Props>) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(options.accPerSemester === null ? '' : String(options.accPerSemester));
  const [mandatory, setMandatory] = useState(options.enrollMandatory);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const parsed = limit.trim() === '' ? null : Number(limit);
  const invalid = parsed !== null && (!Number.isInteger(parsed) || parsed < 0 || parsed > 20);
  const dirty = parsed !== options.accPerSemester || mandatory !== options.enrollMandatory;

  const save = useMutation({
    mutationFn: () => nominalRollApi.saveOptions({ accPerSemester: parsed, enrollMandatory: mandatory }),
    onSuccess: () => {
      setErrors([]);
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby="nr-options-title"
      onClose={onClose}
      className="m-auto w-[min(640px,calc(100vw-32px))] rounded border border-line bg-surface p-0 text-fg shadow-xl backdrop:bg-black/40 print:hidden"
    >
      <div className="flex items-center gap-2 border-b border-line bg-tint px-3 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span id="nr-options-title">» Nominal roll options</span>
        <span className="flex-1" />
        <button type="button" onClick={() => dialog.current?.close()} className="rounded border border-line bg-surface px-2.5 py-0.5 text-xs font-bold normal-case tracking-normal text-brand">
          Close
        </button>
      </div>
      <form
        className="p-3 text-[13px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid && dirty) save.mutate();
        }}
      >
        <fieldset disabled={!canEdit || save.isPending} className="divide-y divide-line rounded border border-line">
          <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <label htmlFor="nr-acc" className="flex-1">
              No. of additional credit courses allowed per semester
              <span className="block text-xs text-muted">Optional courses a student may add on top of the semester’s subjects. Leave blank for no limit.</span>
            </label>
            <input
              id="nr-acc"
              type="number"
              min={0}
              max={20}
              inputMode="numeric"
              value={limit}
              aria-invalid={invalid}
              onChange={(e) => {
                setLimit(e.target.value);
                setSaved(false);
              }}
              className={`w-20 rounded border bg-surface px-2 py-1 text-right tabular-nums ${invalid ? 'border-bad' : 'border-line'}`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
            <span id="nr-mandatory" className="flex-1">
              Enrol regular and arrear subjects mandatorily
              <span className="block text-xs text-muted">When Yes, a student’s regular subjects of the semester and their arrears cannot be taken off the roll.</span>
            </span>
            <div role="radiogroup" aria-labelledby="nr-mandatory" className="flex gap-3">
              {[true, false].map((v) => (
                <label key={String(v)} className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="radio"
                    name="nr-mandatory"
                    checked={mandatory === v}
                    onChange={() => {
                      setMandatory(v);
                      setSaved(false);
                    }}
                  />
                  {v ? 'Yes' : 'No'}
                </label>
              ))}
            </div>
          </div>
        </fieldset>
        {invalid && <p className="mt-2 text-xs text-bad">Enter a whole number from 0 to 20, or leave it blank.</p>}
        {errors.length > 0 && <p role="alert" className="mt-2 text-xs text-bad">{errors.join(' ')}</p>}
        <div className="mt-3 flex items-center justify-end gap-2">
          {saved && !dirty && <span role="status" className="text-xs text-ok">Saved.</span>}
          {canEdit && (
            <button type="submit" disabled={invalid || !dirty || save.isPending} className="rounded border border-brand bg-brand px-4 py-1 text-xs font-semibold text-brand-fg hover:bg-brand-2 disabled:opacity-50">
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">The same options are under Setup → Exam Settings → Registration.</p>
      </form>
      {children && <div className="border-t border-line p-3">{children}</div>}
    </dialog>
  );
}
