import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BranchOption, SubjectMigrateResult } from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';
import { subjectsApi } from './api';

interface Props {
  open: boolean;
  onClose: () => void;
  years: number[];
  branches: BranchOption[];
  /** Where the screen is now; the "from" side starts here. */
  defaultYear: number;
  defaultBranchId: number | null;
}

interface RowState {
  migrate: boolean;
  newCode: string;
}

const FIELD_KEYS = new Set(['toYear', 'toBranchId']);

const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const selectCls = 'rounded border border-line bg-surface px-2 py-1';

/**
 * Carries subjects over to another academic year and/or course. Choose where they come from, mark which ones to
 * migrate (Yes / No), give each the code it will have there, pick the destination and migrate. All or nothing.
 */
export function SubjectMigrationDialog({ open, onClose, years, branches, defaultYear, defaultBranchId }: Props) {
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);

  const [fromYear, setFromYear] = useState(defaultYear);
  const [fromBranchId, setFromBranchId] = useState<number | null>(defaultBranchId);
  const [semester, setSemester] = useState<number | null>(null);
  const [rows, setRows] = useState<Record<number, RowState>>({});
  const [toYear, setToYear] = useState(defaultYear + 1);
  const [toBranchId, setToBranchId] = useState<number | null>(defaultBranchId);
  const [copyStaff, setCopyStaff] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SubjectMigrateResult | null>(null);

  // The "from" side follows the screen each time the dialog is opened.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setFromYear(defaultYear);
      setFromBranchId(defaultBranchId);
      setToYear(defaultYear + 1);
      setToBranchId(defaultBranchId);
      setSemester(null);
      setCopyStaff(false);
      setErrors([]);
      setFieldErrors({});
      setResult(null);
      el.showModal();
    }
    if (!open && el.open) el.close();
    // Only the open flag decides this; the defaults are read at the moment of opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const source = useQuery({
    queryKey: ['subjects', 'migrate-source', fromYear, fromBranchId],
    queryFn: () => subjectsApi.list(fromYear, fromBranchId as number),
    enabled: open && fromBranchId !== null,
  });
  const target = useQuery({
    queryKey: ['subjects', 'migrate-target', toYear, toBranchId],
    queryFn: () => subjectsApi.list(toYear, toBranchId as number),
    enabled: open && toBranchId !== null && toYear >= 2000 && toYear <= 2100,
  });

  const subjects = useMemo(() => source.data?.subjects ?? [], [source.data]);
  const semesters = useMemo(
    () => [...new Set(subjects.map((s) => s.semesterNo).filter((n): n is number => n !== null))].sort((a, b) => a - b),
    [subjects],
  );
  const shown = useMemo(() => subjects.filter((s) => semester === null || s.semesterNo === semester), [subjects, semester]);

  // Every subject starts as Yes with its own code; changing the source starts over.
  useEffect(() => {
    setRows(Object.fromEntries(subjects.map((s) => [s.id, { migrate: true, newCode: s.code }])));
    setResult(null);
    setErrors([]);
    setFieldErrors({});
  }, [subjects]);

  const existingCodes = useMemo(() => new Set((target.data?.subjects ?? []).map((s) => s.code)), [target.data]);
  const chosen = shown.filter((s) => rows[s.id]?.migrate);
  const codeCounts = new Map<string, number>();
  for (const s of chosen) {
    const code = (rows[s.id]?.newCode ?? '').trim();
    codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
  }
  const problemOf = (id: number): string | null => {
    const row = rows[id];
    if (!row?.migrate) return null;
    const code = row.newCode.trim();
    if (code === '') return 'Enter the new code.';
    if ((codeCounts.get(code) ?? 0) > 1) return 'Used twice in this migration.';
    if (existingCodes.has(code)) return 'This code already exists there.';
    return null;
  };
  const serverError = (id: number) => result?.rows.find((r) => r.subjectId === id)?.error ?? null;
  const hasProblem = chosen.some((s) => problemOf(s.id) !== null);

  const setRow = (id: number, change: Partial<RowState>) => {
    setRows((old) => ({ ...old, [id]: { ...(old[id] as RowState), ...change } }));
    setResult(null);
  };
  const setAll = (migrate: boolean) => {
    setRows((old) => {
      const next = { ...old };
      for (const s of shown) next[s.id] = { ...(next[s.id] as RowState), migrate };
      return next;
    });
    setResult(null);
  };

  const migrate = useMutation({
    mutationFn: () =>
      subjectsApi.migrate({
        toYear,
        toBranchId: toBranchId as number,
        copyStaff,
        items: chosen.map((s) => ({ subjectId: s.id, newCode: (rows[s.id]?.newCode ?? '').trim() })),
      }),
    onSuccess: (r) => {
      setResult(r);
      setErrors([]);
      setFieldErrors({});
      if (r.migrated > 0) void queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (e) => {
      const { fields, general } = splitErrors(e, FIELD_KEYS);
      setFieldErrors(fields);
      setErrors(general);
    },
  });

  const done = result !== null && result.migrated > 0;
  const sameSpot = fromYear === toYear && fromBranchId === toBranchId;
  const canMigrate = !done && chosen.length > 0 && !hasProblem && toBranchId !== null && toYear >= 2000 && toYear <= 2100 && !migrate.isPending;
  const toName = branches.find((b) => b.id === toBranchId)?.name ?? '';
  const yearChoices = useMemo(() => [...new Set([...years, defaultYear + 1])].sort((a, b) => b - a), [years, defaultYear]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={(e) => migrate.isPending && e.preventDefault()}
      className="m-auto w-[min(1100px,96vw)] rounded border border-line bg-surface p-0 text-fg backdrop:bg-black/40"
    >
      <div className="flex items-center gap-2 border-b border-line bg-tint px-4 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span className="flex-1">Subjects migration</span>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-7 place-items-center rounded hover:bg-surface">
          ✕
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2 text-[13px]">
        <span className="text-xs font-bold uppercase text-tint-fg">From</span>
        <select aria-label="From year" className={selectCls} value={fromYear} onChange={(e) => setFromYear(Number(e.target.value))}>
          {[...new Set([...years, fromYear])].sort((a, b) => b - a).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select aria-label="From course" className={`${selectCls} min-w-[260px] max-w-full`} value={fromBranchId ?? ''} onChange={(e) => setFromBranchId(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Select the course…</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name} ({b.path})</option>
          ))}
        </select>
        <span className="text-xs font-bold uppercase text-tint-fg">Semester</span>
        <select aria-label="Semester" className={selectCls} value={semester ?? ''} onChange={(e) => setSemester(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">All</option>
          {semesters.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <span className="flex-1" />
        <button type="button" className={`${btn} border-line bg-surface text-fg`} onClick={() => setAll(true)} disabled={shown.length === 0 || done}>
          All Yes
        </button>
        <button type="button" className={`${btn} border-line bg-surface text-fg`} onClick={() => setAll(false)} disabled={shown.length === 0 || done}>
          All No
        </button>
      </div>

      <div className="max-h-[52vh] overflow-auto">
        {fromBranchId === null ? (
          <p className="p-4 text-muted">Choose the course to migrate from.</p>
        ) : source.isLoading ? (
          <p className="p-4 text-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-muted">There are no subjects for this year, course and semester.</p>
        ) : (
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-xs">
              <tr>
                <th className="px-2 py-1.5">Sem</th>
                <th className="px-2 py-1.5">S.No</th>
                <th className="px-2 py-1.5">Part</th>
                <th className="px-2 py-1.5">P.No</th>
                <th className="px-2 py-1.5">Code</th>
                <th className="w-full px-2 py-1.5">Title</th>
                <th className="px-2 py-1.5 text-center">Migrate</th>
                <th className="px-2 py-1.5">New code</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const row = rows[s.id] ?? { migrate: false, newCode: s.code };
                const problem = serverError(s.id) ?? problemOf(s.id);
                return (
                  <tr key={s.id} className={`border-b border-line align-top ${row.migrate ? '' : 'text-muted'}`}>
                    <td className="px-2 py-1">{s.semesterNo}</td>
                    <td className="px-2 py-1">{s.serialNo ?? ''}</td>
                    <td className="px-2 py-1">{s.partNo ?? ''}</td>
                    <td className="px-2 py-1">{s.paperNo}</td>
                    <td className="px-2 py-1 font-mono text-xs">{s.code}</td>
                    <td className="px-2 py-1">{s.name}</td>
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={row.migrate}
                        aria-label={`Migrate ${s.code}`}
                        disabled={done}
                        onClick={() => setRow(s.id, { migrate: !row.migrate })}
                        className={`w-12 rounded border px-2 py-0.5 text-xs font-bold ${row.migrate ? 'border-ok bg-ok-bg text-ok' : 'border-line bg-surface text-muted'}`}
                      >
                        {row.migrate ? 'Yes' : 'No'}
                      </button>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        aria-label={`New code for ${s.code}`}
                        value={row.newCode}
                        maxLength={30}
                        disabled={!row.migrate || done}
                        onChange={(e) => setRow(s.id, { newCode: e.target.value })}
                        className={`w-36 rounded border bg-surface px-2 py-1 font-mono text-xs ${problem ? 'border-bad' : 'border-line'}`}
                      />
                      {problem && <div className="mt-0.5 max-w-[220px] text-[11px] text-bad">{problem}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {errors.length > 0 && (
        <div role="alert" className="mx-4 mt-2 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>That could not be done.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {result && (
        <div role="status" className={`mx-4 mt-2 rounded px-3 py-2 text-[13px] ${done ? 'bg-ok-bg text-ok' : 'bg-bad-bg text-bad'}`}>
          {done
            ? `Migrated ${result.migrated} subjects to ${toYear} · ${toName}.`
            : 'Nothing was migrated. Fix the rows marked in red and try again.'}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2 text-[13px]">
        <span className="text-xs font-bold uppercase text-tint-fg">Migrate to</span>
        <span>
        <input
          aria-label="Migrate to year"
          aria-invalid={!!fieldErrors.toYear}
          type="number"
          min={2000}
          max={2100}
          list="migrate-years"
          value={toYear}
          disabled={done}
          onChange={(e) => {
            setToYear(Number(e.target.value));
            setFieldErrors(({ toYear: _, ...rest }) => rest);
            setResult(null);
          }}
          className={`${selectCls} w-24`}
        />
        <FieldError message={fieldErrors.toYear} />
        </span>
        <datalist id="migrate-years">
          {yearChoices.map((y) => (
            <option key={y} value={y} />
          ))}
        </datalist>
        <span>
        <select
          aria-label="Migrate to course"
          aria-invalid={!!fieldErrors.toBranchId}
          className={`${selectCls} min-w-[260px] max-w-full`}
          value={toBranchId ?? ''}
          disabled={done}
          onChange={(e) => {
            setToBranchId(e.target.value === '' ? null : Number(e.target.value));
            setFieldErrors(({ toBranchId: _, ...rest }) => rest);
            setResult(null);
          }}
        >
          <option value="">Select the course…</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name} ({b.path})</option>
          ))}
        </select>
        <FieldError message={fieldErrors.toBranchId} />
        </span>
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={copyStaff} disabled={done} onChange={(e) => setCopyStaff(e.target.checked)} />
          Also copy handling staff
        </label>
        <span className="flex-1" />
        {sameSpot && !done && <span className="text-xs text-muted">Same year and course: give every subject a new code.</span>}
        <button type="button" onClick={onClose} className={`${btn} border-line bg-surface text-fg`}>
          {done ? 'Close' : 'Cancel'}
        </button>
        {!done && (
          <button
            type="button"
            disabled={!canMigrate}
            onClick={() => migrate.mutate()}
            className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100!`}
          >
            {migrate.isPending ? 'Migrating…' : `Migrate ${chosen.length} subject${chosen.length === 1 ? '' : 's'}`}
          </button>
        )}
      </div>
    </dialog>
  );
}
