import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SubjectImportResult } from '@ems/shared';
import { errorLines } from '../../lib/errors';
import { subjectsApi } from './api';

interface Props {
  open: boolean;
  onClose: () => void;
}

const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

/** Upload a course list (Excel). The file is checked first; it is only saved when every row is fine. */
export function SubjectImportDialog({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<SubjectImportResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const reset = () => {
    setFile(null);
    setResult(null);
    setErrors([]);
    setShowAll(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const check = useMutation({
    mutationFn: (f: File) => subjectsApi.importFile(f, true),
    onSuccess: (r) => {
      setResult(r);
      setErrors([]);
    },
    onError: (e) => {
      setResult(null);
      setErrors(errorLines(e));
    },
  });
  const save = useMutation({
    mutationFn: (f: File) => subjectsApi.importFile(f, false),
    onSuccess: (r) => {
      setResult(r);
      setErrors([]);
      if (r.imported > 0) void queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (e) => setErrors(errorLines(e)),
  });
  const busy = check.isPending || save.isPending;

  const choose = (f: File | null) => {
    setFile(f);
    setResult(null);
    setErrors([]);
    setShowAll(false);
    if (f) check.mutate(f);
  };

  const downloadTemplate = async () => {
    try {
      const blob = await subjectsApi.importTemplate();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'subject-import-template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErrors(errorLines(e));
    }
  };

  const done = result !== null && result.imported > 0;
  const allValid = result !== null && result.total > 0 && result.valid === result.total;
  const shown = result ? (showAll ? result.rows : result.rows.filter((r) => r.errors.length > 0 || r.notes.length > 0)) : [];
  const visible = shown.slice(0, 200);

  return (
    <dialog
      ref={dialog}
      onClose={close}
      onCancel={(e) => busy && e.preventDefault()}
      className="m-auto w-[min(900px,94vw)] rounded border border-line bg-surface p-0 text-fg backdrop:bg-black/40"
    >
      <div className="flex items-center gap-2 border-b border-line bg-tint px-4 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span className="flex-1">Import subjects from Excel</span>
        <button type="button" onClick={close} aria-label="Close" className="grid size-7 place-items-center rounded hover:bg-surface">
          ✕
        </button>
      </div>

      <div className="max-h-[75vh] overflow-y-auto px-4 py-3 text-[13px]">
        <p className="text-muted">
          Each row of the sheet is one subject. The first row holds the column names. Marks columns can use your own names
          (CIAMaximum, CAMax, ESEMinimum ...). The file is checked first; nothing is saved unless every row is correct.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".xlsx"
            disabled={busy || done}
            onChange={(e) => choose(e.target.files?.[0] ?? null)}
            aria-label="Excel file"
            className="max-w-full text-xs"
          />
          <button type="button" onClick={() => void downloadTemplate()} className={`${btn} border-line bg-surface text-fg`}>
            Download blank template
          </button>
        </div>

        {busy && <p className="mt-3 text-muted">{save.isPending ? 'Importing…' : 'Checking the file…'}</p>}

        {errors.length > 0 && (
          <div role="alert" className="mt-3 rounded bg-bad-bg px-3 py-2 text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">
              {errors.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {result && (
          <div className="mt-3">
            <div
              role="status"
              className={`rounded px-3 py-2 ${done ? 'bg-ok-bg text-ok' : allValid ? 'bg-ok-bg text-ok' : 'bg-bad-bg text-bad'}`}
            >
              {done
                ? `Imported ${result.imported} subjects.`
                : allValid
                  ? `All ${result.total} rows are correct and ready to import.`
                  : `${result.total - result.valid} of ${result.total} rows have problems. Fix the sheet and choose it again; nothing has been saved.`}
            </div>

            {result.ignoredColumns.length > 0 && (
              <p className="mt-2 text-muted">Columns not used: {result.ignoredColumns.join(', ')}.</p>
            )}

            {shown.length > 0 && (
              <>
                <table className="mt-3 w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="px-2 py-1">Row</th>
                      <th className="px-2 py-1">Code</th>
                      <th className="px-2 py-1">Name</th>
                      <th className="px-2 py-1">Goes to</th>
                      <th className="px-2 py-1">Problems / notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.row} className="border-b border-line align-top">
                        <td className="px-2 py-1">{r.row}</td>
                        <td className="px-2 py-1">{r.code}</td>
                        <td className="px-2 py-1">{r.name}</td>
                        <td className="px-2 py-1">{r.target}</td>
                        <td className="px-2 py-1">
                          {r.errors.map((m) => (
                            <div key={m} className="text-bad">{m}</div>
                          ))}
                          {r.notes.map((m) => (
                            <div key={m} className="text-muted">{m}</div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shown.length > visible.length && <p className="mt-1 text-muted">Showing the first {visible.length} of {shown.length}.</p>}
              </>
            )}
            {!done && result.rows.length > shown.length && !showAll && (
              <button type="button" onClick={() => setShowAll(true)} className="mt-2 text-xs underline">
                Show all {result.rows.length} rows
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-line px-4 py-2">
        <button type="button" onClick={close} className={`${btn} border-line bg-surface text-fg`}>
          {done ? 'Close' : 'Cancel'}
        </button>
        {!done && (
          <button
            type="button"
            disabled={!file || !allValid || busy}
            onClick={() => file && save.mutate(file)}
            className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100!`}
          >
            {result && allValid ? `Import ${result.total} subjects` : 'Import'}
          </button>
        )}
      </div>
    </dialog>
  );
}
