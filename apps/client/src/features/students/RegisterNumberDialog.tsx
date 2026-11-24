import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  REGISTER_CATEGORIES,
  REGISTER_NO_PATTERN,
  REGISTER_SERIAL_MAX,
  REGISTER_SORT_DIRECTIONS,
  REGISTER_SORT_ORDERS,
  type RegisterCategory,
  type RegisterSortDirection,
  type RegisterSortOrder,
  type StudentNode,
} from '@ems/shared';
import { errorLines } from '../../lib/errors';
import { studentsApi } from './api';

interface Props {
  open: boolean;
  onClose: () => void;
  year: number;
  branchId: number;
  branchName: string;
  students: StudentNode[];
}

const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const primary = `${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2`;
const plain = `${btn} border-line bg-surface text-fg`;
const input = 'rounded border border-line bg-surface px-2 py-1 text-[13px]';

/** A prefix part as a labelled box, so each one can be checked on its own. */
function Part({ label, value, missing }: { label: string; value: string; missing?: string }) {
  return (
    <div className={`rounded border px-3 py-1.5 ${value ? 'border-line' : 'border-bad'}`}>
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`font-mono text-base ${value ? '' : 'text-bad'}`}>{value || missing || '—'}</div>
    </div>
  );
}

const Required = () => <span className="text-bad" aria-hidden="true"> *</span>;

/** A value that follows `value` after it has stopped changing for `ms`, so typing does not reload on every key. */
function useDebounced<T>(value: T, ms: number): T {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return out;
}

/**
 * Register numbers: "Whole branch" numbers every regular student without one, in the chosen order, after the user has
 * checked the prefix. "One student" types a number in by hand, for lateral-entry students who cannot be sorted in.
 * The title, tabs and buttons stay in place; only the middle scrolls.
 */
export function RegisterNumberDialog({ open, onClose, year, branchId, branchName, students }: Props) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'bulk' | 'single'>('bulk');
  const [mode, setMode] = useState<RegisterCategory>('REGULAR');
  const [sortBy, setSortBy] = useState<RegisterSortOrder>('NAME');
  const [sortDir, setSortDir] = useState<RegisterSortDirection>('ASC');
  // The box holds exactly what is typed (empty is allowed while editing); null means "use the suggested number".
  const [startText, setStartText] = useState<string | null>(null);
  const [confirmedFor, setConfirmedFor] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [studentId, setStudentId] = useState<number | null>(null);
  const [manualNo, setManualNo] = useState('');

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const typed = startText !== null && /^\d{1,3}$/.test(startText) ? Number(startText) : undefined;
  const typedValid = typed !== undefined && typed >= 1 && typed <= REGISTER_SERIAL_MAX;
  // Only ask the server once the user pauses, and keep showing the last answer meanwhile so nothing flickers.
  const wanted = useDebounced(typedValid ? typed : undefined, 350);
  const preview = useQuery({
    queryKey: ['students', 'register-preview', year, branchId, mode, sortBy, sortDir, wanted ?? null],
    queryFn: () => studentsApi.registerPreview(year, branchId, sortBy, sortDir, wanted, mode),
    enabled: open && tab === 'bulk',
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });
  const p = preview.data;
  const settling = preview.isFetching || (typedValid ? typed : undefined) !== wanted;

  let startError = '';
  if (startText !== null) {
    if (startText === '') startError = 'Enter the starting number.';
    else if (!typedValid) startError = 'The starting number must be between 001 and 999.';
  }
  const startShown = startText ?? (p ? String(p.startSerial).padStart(3, '0') : '');

  const key = p ? `${p.prefix}|${p.admissionMode}|${p.startSerial}|${sortBy}|${sortDir}` : '';
  const category = REGISTER_CATEGORIES.find((c) => c.value === mode) ?? REGISTER_CATEGORIES[0];
  /** Another mode of admission starts from its own range, so a number typed for the previous one is dropped. */
  const chooseMode = (next: RegisterCategory) => {
    setMode(next);
    setStartText(null);
    setConfirmedFor('');
    setErrors([]);
    setMessage('');
  };
  const checked = p !== undefined && p.prefix !== '' && confirmedFor === key && !settling;
  const canRun = checked && startError === '' && p.problems.length === 0 && p.toNumber > 0;

  const done = () => void queryClient.invalidateQueries({ queryKey: ['students'] });

  const generate = useMutation({
    mutationFn: () =>
      studentsApi.registerGenerate({
        academicYear: year, branchId, admissionMode: mode, sortBy, sortDir, startSerial: p?.startSerial ?? 1, confirmedPrefix: p?.prefix ?? '',
      }),
    onSuccess: (r) => {
      setErrors([]);
      setMessage(`Numbered ${r.numbered} students: ${r.first} to ${r.last}.`);
      setConfirmedFor('');
      setStartText(null);
      done();
    },
    onError: (e) => setErrors(errorLines(e)),
  });

  const manual = useMutation({
    mutationFn: () => studentsApi.registerManual(studentId as number, manualNo.trim()),
    onSuccess: (r) => {
      setErrors([]);
      setMessage(`Saved ${r.registerNo}.`);
      setManualNo('');
      setStudentId(null);
      done();
    },
    onError: (e) => setErrors(errorLines(e)),
  });

  const choices = useMemo(
    () => [...students].sort((a, b) => Number(a.registerNo !== '') - Number(b.registerNo !== '') || a.name.localeCompare(b.name)),
    [students],
  );
  const chosen = students.find((s) => s.id === studentId);
  const manualValid = REGISTER_NO_PATTERN.test(manualNo.trim());

  const close = () => {
    setErrors([]);
    setMessage('');
    setConfirmedFor('');
    setStartText(null);
    setStudentId(null);
    setManualNo('');
    onClose();
  };
  const switchTab = (t: 'bulk' | 'single') => {
    setTab(t);
    setErrors([]);
    setMessage('');
  };
  const tabClass = (t: string) => `border-b-2 px-3 py-1.5 text-xs font-medium ${tab === t ? 'border-brand text-fg' : 'border-transparent text-muted'}`;
  const busy = generate.isPending || manual.isPending;

  return (
    <dialog
      ref={dialog}
      onClose={close}
      onCancel={(e) => busy && e.preventDefault()}
      className="m-auto h-[min(88vh,760px)] w-[min(780px,94vw)] flex-col overflow-hidden rounded border border-line bg-surface p-0 text-fg backdrop:bg-black/40 open:flex"
    >
      {/* Fixed: title and tabs */}
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-tint px-4 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span className="flex-1">Register numbers · {year} · {branchName}</span>
        <button type="button" onClick={close} aria-label="Close" className="grid size-7 place-items-center rounded hover:bg-surface">✕</button>
      </div>
      <div className="flex shrink-0 gap-1 border-b border-line px-3">
        <button type="button" className={tabClass('bulk')} onClick={() => switchTab('bulk')}>Whole branch</button>
        <button type="button" className={tabClass('single')} onClick={() => switchTab('single')}>One student (lateral entry)</button>
      </div>

      {/* Scrolls: everything between the tabs and the buttons */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-[13px]">
        {errors.length > 0 && (
          <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-bad">
            <ul className="list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}
        {message && <div role="status" className="mb-3 rounded bg-ok-bg px-3 py-2 text-ok">{message}</div>}

        {tab === 'bulk' && (
          <>
            <p className="text-muted">
              Gives a register number to every student of the chosen mode of admission in this branch and year who has none yet. Students who already have one are
              never changed. Each mode numbers from its own range, so the groups never meet. Fields marked <span className="text-bad">*</span> are required.
            </p>

            <div className="mt-3 flex flex-wrap items-start gap-4">
              <label className="grid gap-1">
                <span className="text-xs text-muted">Mode of admission<Required /></span>
                <select className={input} value={mode} onChange={(e) => chooseMode(e.target.value as RegisterCategory)}>
                  {REGISTER_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted">Order by<Required /></span>
                <select className={input} value={sortBy} onChange={(e) => setSortBy(e.target.value as RegisterSortOrder)}>
                  {REGISTER_SORT_ORDERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted">Direction<Required /></span>
                <select className={input} value={sortDir} onChange={(e) => setSortDir(e.target.value as RegisterSortDirection)}>
                  {REGISTER_SORT_DIRECTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted">Starting number<Required /></span>
                <input
                  className={`${input} w-28 font-mono ${startError ? 'border-bad' : ''}`}
                  inputMode="numeric"
                  maxLength={3}
                  required
                  aria-invalid={startError !== ''}
                  value={startShown}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setStartText(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  onBlur={() => startText !== null && /^\d{1,3}$/.test(startText) && setStartText(startText.padStart(3, '0'))}
                />
              </label>
            </div>
            {startError && <p role="alert" className="mt-1 text-xs text-bad">{startError}</p>}

            {preview.isError && <p className="mt-3 text-bad">{errorLines(preview.error).join(' ')}</p>}
            {!p && preview.isLoading && <p className="mt-3 text-muted">Loading…</p>}

            {p && (
              <div className={settling ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
                <div className="mt-3 flex flex-wrap items-stretch gap-2">
                  <Part label="Institution code (Institution Settings)" value={p.institutionCode} missing="not set" />
                  <Part label="Year (last 2 digits)" value={p.yearCode} />
                  <Part label="Branch code" value={p.branchCode} missing="invalid" />
                  <div className="rounded border border-line px-3 py-1.5">
                    <div className="text-[11px] text-muted">Prefix</div>
                    <div className="font-mono text-base font-semibold">{p.prefix || '—'}</div>
                  </div>
                </div>

                <p className="mt-3 text-muted">
                  {p.totalStudents} students in this branch · {p.alreadyNumbered} already numbered · <b className="text-fg">{p.toNumber} {category.label.toLowerCase()} to number now</b>
                </p>
                {p.toNumber === 0 && (
                  <p className="mt-2 rounded bg-tint px-3 py-2 text-muted">
                    {p.inMode === 0
                      ? `There are no ${category.label.toLowerCase()} students in ${branchName} for this batch.`
                      : `All ${p.inMode} ${category.label.toLowerCase()} students here already have a register number.`}
                  </p>
                )}
                {p.toNumber > 0 && <p className="mt-1 text-xs text-muted">Showing the {category.label.toLowerCase()} students of {branchName} who have no register number yet.</p>}

                {p.problems.length > 0 && (
                  <ul className="mt-2 list-disc rounded bg-bad-bg py-2 pl-7 pr-3 text-bad">{p.problems.map((m) => <li key={m}>{m}</li>)}</ul>
                )}

                {p.rows.length > 0 && (
                  <table className="mt-3 w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line">
                        <th className="sticky top-[-12px] bg-surface px-2 py-1">Register number</th>
                        <th className="sticky top-[-12px] bg-surface px-2 py-1">Admission no</th>
                        <th className="sticky top-[-12px] bg-surface px-2 py-1">Name</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.rows.map((r) => (
                        <tr key={r.studentId} className="border-b border-line">
                          <td className="px-2 py-1 font-mono">{r.registerNo}</td><td className="px-2 py-1">{r.admissionNo}</td><td className="px-2 py-1">{r.name}</td>
                        </tr>
                      ))}
                      {p.toNumber > p.rows.length && (
                        <tr><td colSpan={3} className="px-2 py-1 text-muted">… and {p.toNumber - p.rows.length} more</td></tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'single' && (
          <>
            <p className="text-muted">
              For a student who joined later (lateral entry): type the whole register number (12 to 14 digits). It is not part of the sorted run.
              {p?.prefix ? <> The prefix for this branch and year is <b className="font-mono">{p.prefix}</b>.</> : null}
              {' '}Fields marked <span className="text-bad">*</span> are required.
            </p>
            <div className="mt-3 grid gap-3">
              <label className="grid gap-1">
                <span className="text-xs text-muted">Student<Required /></span>
                <select className={input} required value={studentId ?? ''} onChange={(e) => setStudentId(e.target.value === '' ? null : Number(e.target.value))}>
                  <option value="">Choose a student…</option>
                  {choices.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} · {s.admissionNo}{s.registerNo ? ` · has ${s.registerNo}` : ' · no number'}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted">Register number (12 to 14 digits)<Required /></span>
                <input
                  className={`${input} w-56 font-mono`}
                  inputMode="numeric"
                  maxLength={14}
                  required
                  value={manualNo}
                  onChange={(e) => setManualNo(e.target.value.replace(/\D/g, ''))}
                />
              </label>
              {chosen?.registerNo && <p className="text-bad">This student already has {chosen.registerNo}. Saving will replace it.</p>}
            </div>
          </>
        )}
      </div>

      {/* Fixed: confirmation and buttons */}
      <div className="shrink-0 border-t border-line bg-surface px-4 py-3 text-[13px]">
        {tab === 'bulk' ? (
          <>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={!p || p.problems.length > 0 || p.toNumber === 0 || startError !== '' || settling}
                checked={checked}
                onChange={(e) => setConfirmedFor(e.target.checked ? key : '')}
              />
              <span>I have checked that the prefix <b className="font-mono">{p?.prefix || '—'}</b> and the numbers above are correct.</span>
            </label>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className={plain} onClick={close}>Close</button>
              <button type="button" className={primary} disabled={!canRun || generate.isPending} onClick={() => generate.mutate()}>
                {generate.isPending ? 'Numbering…' : `Generate ${p?.toNumber ?? 0} ${category.label.toLowerCase()} register numbers`}
              </button>
            </div>
          </>
        ) : (
          <div className="flex justify-end gap-2">
            <button type="button" className={plain} onClick={close}>Close</button>
            <button type="button" className={primary} disabled={studentId === null || !manualValid || manual.isPending} onClick={() => manual.mutate()}>
              {manual.isPending ? 'Saving…' : 'Save register number'}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
