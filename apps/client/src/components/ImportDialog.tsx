import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SubjectImportResult } from '@ems/shared';
import { errorLines } from '../lib/errors';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Heading, for example "Import students from Excel". */
  title: string;
  /** One or two sentences under the heading. */
  intro: string;
  /** What one row is called in messages, for example "students". */
  noun: string;
  /** Cached data starting with this key is reloaded after a successful import. */
  invalidateKey: string;
  /** Checks (dryRun) or saves the file. */
  upload: (file: File, dryRun: boolean, skipInvalid: boolean) => Promise<SubjectImportResult>;
  /** The blank workbook. */
  template: () => Promise<Blob>;
  templateName: string;
  /** Text of the template button. */
  templateLabel?: string;
  /** False hides "skip rows with problems": the file is saved only when every row is correct. */
  allowSkip?: boolean;
  /** Heading of the "Code" column in the result table. */
  codeLabel?: string;
  /** Heading of the "Name" column in the result table. */
  nameLabel?: string;
}

const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

/**
 * Upload an Excel list. The file is checked first and the result is listed row by row. By default it is saved only when
 * every row is correct; "skip rows with problems" saves the correct ones and leaves the rest for the user to fix and upload again.
 */
export function ImportDialog({ open, onClose, title, intro, noun, invalidateKey, upload, template, templateName, allowSkip = true, templateLabel = 'Download blank template', codeLabel = 'Code', nameLabel = 'Name' }: Props) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<SubjectImportResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(false);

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
    setSkipInvalid(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const check = useMutation({
    mutationFn: (f: File) => upload(f, true, false),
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
    mutationFn: (f: File) => upload(f, false, skipInvalid),
    onSuccess: (r) => {
      setResult(r);
      setErrors([]);
      if (r.imported > 0) void queryClient.invalidateQueries({ queryKey: [invalidateKey] });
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
      const blob = await template();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = templateName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErrors(errorLines(e));
    }
  };

  const done = result !== null && result.imported > 0;
  const bad = result ? result.total - result.valid : 0;
  const allValid = result !== null && result.total > 0 && bad === 0;
  const canSave = result !== null && !done && result.valid > 0 && (allValid || skipInvalid);
  const shown = result ? (showAll ? result.rows : result.rows.filter((r) => r.errors.length > 0 || r.notes.length > 0)) : [];
  const visible = shown.slice(0, 200);

  let summary = '';
  if (result) {
    if (done) summary = bad > 0 ? `Imported ${result.imported} ${noun}. ${bad} rows with problems were skipped.` : `Imported ${result.imported} ${noun}.`;
    else if (allValid) summary = `All ${result.total} rows are correct and ready to import.`;
    else summary = `${bad} of ${result.total} rows have problems. ${result.valid} are correct. Nothing has been saved yet${allowSkip ? '' : ': fix the rows below and upload the sheet again'}.`;
  }
  const tone = result && (done || allValid) ? 'bg-ok-bg text-ok' : 'bg-bad-bg text-bad';

  return (
    <dialog
      ref={dialog}
      onClose={close}
      onCancel={(e) => busy && e.preventDefault()}
      className={`m-auto rounded border border-line bg-surface p-0 text-fg backdrop:bg-black/40 ${result ? 'w-[min(900px,94vw)]' : 'w-[min(520px,94vw)]'}`}
    >
      <div className="flex items-center gap-2 border-b border-line bg-tint px-4 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span className="flex-1">{title}</span>
        <button type="button" onClick={close} aria-label="Close" className="grid size-7 place-items-center rounded hover:bg-surface">
          ✕
        </button>
      </div>

      <div className="max-h-[75vh] overflow-y-auto px-4 py-3 text-[13px]">
        {intro && <p className="text-muted">{intro}</p>}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={`${btn} border-line bg-surface text-fg ${busy || done ? 'opacity-50' : 'cursor-pointer hover:bg-tint'}`}>
            Select Excel file
            <input
              type="file"
              accept=".xlsx"
              disabled={busy || done}
              onChange={(e) => choose(e.target.files?.[0] ?? null)}
              aria-label="Excel file"
              className="sr-only"
            />
          </label>
          <span className="min-w-0 max-w-[16rem] truncate text-xs text-muted">{file ? file.name : 'No file selected'}</span>
          <span className="flex-1" />
          <button type="button" onClick={() => void downloadTemplate()} className="text-xs underline hover:text-fg">
            {templateLabel}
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
            <div role="status" className={`rounded px-3 py-2 ${tone}`}>
              {summary}
            </div>

            {allowSkip && !done && bad > 0 && result.valid > 0 && (
              <label className="mt-2 flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={skipInvalid} onChange={(e) => setSkipInvalid(e.target.checked)} />
                <span>
                  Import the {result.valid} correct rows and skip the {bad} with problems. Fix those in the sheet and upload them again later.
                </span>
              </label>
            )}

            {result.ignoredColumns.length > 0 && <p className="mt-2 text-muted">Columns not used: {result.ignoredColumns.join(', ')}.</p>}

            {shown.length > 0 && (
              <>
                <table className="mt-3 w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line">
                      <th className="px-2 py-1">Row</th>
                      <th className="px-2 py-1">{codeLabel}</th>
                      <th className="px-2 py-1">{nameLabel}</th>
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
            disabled={!file || !canSave || busy}
            onClick={() => file && save.mutate(file)}
            className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100!`}
          >
            {canSave && result ? `Import ${allValid ? result.total : result.valid} ${noun}` : 'Import'}
          </button>
        )}
      </div>
    </dialog>
  );
}
