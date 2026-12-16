import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { markText, parseMarkText, type CycleOption, type MarksData, type MarksFilter, type MarksImportResult, type MarksScreen } from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { api } from '../../lib/api';
import { askConfirm } from '../../lib/confirm';
import { errorLines } from '../../lib/errors';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
/** Internal tests run within a semester: the year and semester, not the end-semester or supplementary exam. */
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]}${c.isCurrent ? ' (current)' : ''}`;

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

const params = (f: MarksFilter) => ({
  ...(f.cycleId !== null && { cycleId: f.cycleId }),
  ...(f.batchYear !== null && { batchYear: f.batchYear }),
  ...(f.branchId !== null && { branchId: f.branchId }),
  ...(f.section !== '' && { section: f.section }),
});
const keyOf = (studentId: number, subjectId: number) => `${studentId}:${subjectId}`;

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * Internal Marks Processing: the students of a saved nominal roll against their subjects, each cell an internal mark, AB
 * (absent) or AS (shortage of attendance). Marks can be typed, or imported from and exported to Excel.
 */
export default function InternalMarksPage() {
  const { can } = useAccess();
  const canEdit = can('internal-marks-processing', 'FULL');
  const queryClient = useQueryClient();

  const [choice, setChoice] = useState<Partial<MarksFilter>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [importResult, setImportResult] = useState<MarksImportResult | null>(null);

  const screen = useQuery({ queryKey: ['marks', 'screen'], queryFn: async () => (await api.get<MarksScreen>('/internal-marks/screen')).data });
  const start = screen.data;
  const batchYear = choice.batchYear ?? start?.filter.batchYear ?? null;
  // The branches Programmes & Branches lists for the batch on screen; a branch not in it gives way to the batch's first.
  const batchBranches = branchesOfBatch(start?.branches ?? [], batchYear, start?.batches);
  const filter: MarksFilter = {
    cycleId: choice.cycleId ?? start?.filter.cycleId ?? null,
    batchYear,
    branchId: branchInBatch(batchBranches, choice.branchId ?? start?.filter.branchId),
    section: choice.section ?? start?.filter.section ?? '',
  };
  const isStart = start !== undefined && JSON.stringify(filter) === JSON.stringify(start.filter);
  const key = ['marks', 'data', filter];
  const loaded = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<MarksData>('/internal-marks', { params: params(filter) })).data,
    enabled: start !== undefined && !isStart && filter.cycleId !== null && filter.batchYear !== null && filter.branchId !== null,
  });
  const data: MarksData | undefined = isStart ? start : loaded.data;
  const decimals = data?.decimals ?? 0;

  /** The edits that parse and differ from what is saved, and the ones that do not parse. */
  const { changes, invalid } = useMemo(() => {
    const out: { studentId: number; subjectId: number; status: string; mark: number | null }[] = [];
    const bad = new Set<string>();
    for (const [k, text] of Object.entries(edits)) {
      const [studentId, subjectId] = k.split(':').map(Number) as [number, number];
      const parsed = parseMarkText(text, decimals);
      if ('error' in parsed) {
        bad.add(k);
        continue;
      }
      const saved0 = data?.students.find((s) => s.studentId === studentId)?.marks[subjectId];
      if (markText(saved0) !== markText(parsed.cell)) out.push({ studentId, subjectId, ...parsed.cell });
    }
    return { changes: out, invalid: bad };
  }, [edits, data, decimals]);
  const dirty = Object.keys(edits).length > 0;

  const choose = async (next: Partial<MarksFilter>) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setChoice({ ...choice, ...next });
    setEdits({});
    setErrors([]);
    setSaved(false);
    setImportResult(null);
  };
  const edit = (studentId: number, subjectId: number, text: string) => {
    setSaved(false);
    setEdits((e) => ({ ...e, [keyOf(studentId, subjectId)]: text }));
  };
  const store = (result: MarksData) => {
    if (isStart) queryClient.setQueryData(['marks', 'screen'], (old: MarksScreen | undefined) => (old ? { ...old, ...result } : old));
    else queryClient.setQueryData(key, result);
  };

  const save = useMutation({
    mutationFn: async () =>
      (await api.put<MarksData>('/internal-marks', { cycleId: filter.cycleId, entries: changes }, { params: params({ ...filter, cycleId: null }) })).data,
    onSuccess: (result) => {
      store(result);
      setEdits({});
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async (kind: 'blank' | 'export') => (await api.get<Blob>(`/internal-marks/${kind}`, { params: params(filter), responseType: 'blob' })).data,
    onSuccess: (blob, kind) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = kind === 'blank' ? 'internal-marks-blank.xlsx' : 'internal-marks.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not download the file.']),
  });
  const runImport = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const body = new FormData();
      body.append('file', file as File);
      return (await api.post<MarksImportResult>('/internal-marks/import', body, { params: { ...params(filter), dryRun, skipInvalid } })).data;
    },
    onSuccess: async (result) => {
      setImportResult(result);
      if (result.committed) {
        store((await api.get<MarksData>('/internal-marks', { params: params(filter) })).data);
        setSaved(true);
      }
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const cells = data ? data.students.length * data.subjects.length : 0;
  let emptyText = 'There is nothing to show for these choices.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((start?.cycles.length ?? 0) === 0) emptyText = 'There is no semester yet. Add its end-semester exam cycle under Setup → Exam Settings first.';
  else if (data && !data.rollExists) emptyText = 'No nominal roll has been saved for this cycle, batch and branch yet. Build it under Exam Preparation → Nominal Roll first.';
  else if (data && data.students.length === 0) emptyText = 'No students match these choices.';

  return (
    <section aria-label="Internal marks processing" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg print:hidden">
        <span>Internal marks</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        <span className="flex flex-wrap gap-2 normal-case tracking-normal">
          <button type="button" className={plain} disabled={!data?.rollExists || download.isPending} onClick={() => download.mutate('blank')}>Export Blank</button>
          {canEdit && (
            <button type="button" className={plain} disabled={!data?.rollExists || dirty} onClick={() => (setImportOpen(!importOpen), setImportResult(null))} title={dirty ? 'Save or cancel your changes first' : undefined}>
              Import Excel
            </button>
          )}
          <button type="button" className={plain} disabled={!data?.rollExists || dirty || download.isPending} onClick={() => download.mutate('export')}>Export Excel</button>
          <button type="button" className={plain} disabled={cells === 0} onClick={() => window.print()}>Print PDF</button>
          {canEdit && (
            <>
              <button type="button" className={plain} disabled={!dirty || save.isPending} onClick={() => (setEdits({}), setErrors([]))}>Cancel</button>
              <button type="button" className={`${btn} ${primary}`} disabled={changes.length === 0 || invalid.size > 0 || save.isPending} onClick={() => save.mutate()}>
                {save.isPending ? 'Saving…' : 'Save'}
              </button>
            </>
          )}
        </span>
      </div>

      <div className="min-h-0 overflow-y-auto pb-2">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-x-5 gap-y-3 border-b border-line px-3.5 py-3 print:hidden">
          <Field id="im-cycle" label="Year · semester">
            <select id="im-cycle" className={inputCls} value={filter.cycleId ?? ''} onChange={(e) => void choose({ cycleId: Number(e.target.value) })}>
              {(start?.cycles ?? []).length === 0 && <option value="">No semesters yet</option>}
              {(start?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="im-batch" label="Batch">
            <select id="im-batch" className={inputCls} value={filter.batchYear ?? ''} onChange={(e) => void choose({ batchYear: Number(e.target.value) })}>
              {(start?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field id="im-branch" label="Programme / branch">
            <select id="im-branch" className={inputCls} value={filter.branchId ?? ''} onChange={(e) => void choose({ branchId: Number(e.target.value) })}>
              {batchBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field id="im-section" label="Section">
            <select id="im-section" className={inputCls} value={filter.section} onChange={(e) => void choose({ section: e.target.value })}>
              <option value="">All</option>
              {(data?.sections ?? start?.sections ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>

        {importOpen && canEdit && (
          <div className="m-3 rounded border border-line bg-surface-2 px-3.5 py-3 text-[13px] print:hidden">
            <p className="mb-2 text-xs text-muted">
              Upload the template from Export Blank, filled in. Empty cells change nothing. Marks are checked against each subject&apos;s internal maximum first.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input type="file" accept=".xlsx" aria-label="Excel file" onChange={(e) => (setFile(e.target.files?.[0] ?? null), setImportResult(null))} />
              <button type="button" className={plain} disabled={!file || runImport.isPending} onClick={() => runImport.mutate(true)}>Check file</button>
              <button type="button" className={`${btn} ${primary}`} disabled={!file || runImport.isPending} onClick={() => runImport.mutate(false)}>Import</button>
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={skipInvalid} onChange={(e) => setSkipInvalid(e.target.checked)} />
                Skip rows with errors
              </label>
            </div>
            {importResult && (
              <div role="status" className="mt-3">
                <p>
                  {importResult.totalRows} rows read: <b>{importResult.validMarks}</b> mark(s) {importResult.committed ? 'saved' : 'to save'}, {importResult.unchanged} unchanged, {importResult.errors.length} error(s).
                  {importResult.dryRun && importResult.errors.length === 0 && importResult.validMarks > 0 && ' The file is fine: choose Import to save it.'}
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-bad">
                    {importResult.errors.slice(0, 50).map((e) => <li key={`${e.row}-${e.message}`}>Row {e.row}: {e.message}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad print:hidden">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}

        {!data || cells === 0 ? (
          <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
        ) : (
          <>
            <p className="px-3.5 pt-3 text-[12.5px] text-muted print:hidden">
              {data.students.length} students · {data.subjects.length} subjects. Enter a mark, AB for absent or AS for shortage of attendance
              {decimals === 0 ? '' : ` (up to ${decimals} decimal place${decimals === 1 ? '' : 's'})`}.
            </p>
            <fieldset disabled={!canEdit} className="contents">
              <div className="overflow-x-auto px-3.5 py-3">
                <table className="border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      <th className="border border-line px-2 py-1.5 font-bold">S.No</th>
                      <th className="border border-line px-2 py-1.5 font-bold">Register No.</th>
                      <th className="border border-line px-2 py-1.5 font-bold">Name</th>
                      {data.subjects.map((s) => (
                        <th key={s.id} className="border border-line px-2 py-1.5 text-center font-bold" title={s.name}>
                          <div className="font-mono">{s.code}</div>
                          <div className="font-normal text-muted">{s.internalMax === null ? 'max –' : `max ${s.internalMax}`}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((st, i) => (
                      <tr key={st.studentId}>
                        <td className="border border-line px-2 py-1">{i + 1}</td>
                        <td className="border border-line px-2 py-1 font-mono text-xs">{st.registerNo}</td>
                        <td className="border border-line px-2 py-1">{st.name}</td>
                        {data.subjects.map((s) => {
                          const k = keyOf(st.studentId, s.id);
                          if (!st.subjectIds.includes(s.id)) return <td key={s.id} className="border border-line bg-tint/40" />;
                          const text = edits[k] ?? markText(st.marks[s.id]);
                          return (
                            <td key={s.id} className="border border-line p-0.5">
                              <input
                                aria-label={`${st.registerNo} ${s.code}`}
                                aria-invalid={invalid.has(k)}
                                className={`w-16 rounded border px-1 py-0.5 text-center ${invalid.has(k) ? 'border-bad bg-bad-bg' : 'border-transparent bg-surface'} ${k in edits ? 'font-semibold' : ''}`}
                                value={text}
                                maxLength={8}
                                onChange={(e) => edit(st.studentId, s.id, e.target.value)}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
          </>
        )}
      </div>
    </section>
  );
}
