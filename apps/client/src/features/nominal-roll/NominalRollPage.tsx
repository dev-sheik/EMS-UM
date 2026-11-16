import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CycleOption, NominalRollData, NominalRollFilter, RollImportResult, RollStudent } from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { errorLines } from '../../lib/errors';
import { nominalRollApi } from './api';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const KIND_LABEL = { REGULAR: 'Regular', ARREAR: 'Arrear', IMPROVEMENT: 'Improvement' } as const;

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

/**
 * Nominal roll: for an exam cycle, batch and programme / branch, which subjects each student registers for.
 * "Auto" builds the roll (nothing is stored until Save); a saved roll is loaded when the filters are chosen.
 */
export default function NominalRollPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('nominal-roll', 'FULL');

  const [choice, setChoice] = useState<Partial<NominalRollFilter>>({});
  const [draft, setDraft] = useState<NominalRollData | null>(null);
  const [edits, setEdits] = useState<RollStudent[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // One call for the first view: the filter choices and the saved roll for the starting filter.
  const screen = useQuery({ queryKey: ['nominal-roll', 'screen'], queryFn: nominalRollApi.screen });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);

  const filter: NominalRollFilter = {
    cycleId: choice.cycleId ?? screen.data?.filter.cycleId ?? null,
    branchId: choice.branchId ?? screen.data?.filter.branchId ?? null,
    batchYear: choice.batchYear ?? null,
  };
  const startFilter = screen.data?.filter;
  const startsHere =
    screen.data !== undefined &&
    filter.cycleId === startFilter?.cycleId &&
    filter.branchId === startFilter?.branchId &&
    (filter.batchYear === null || filter.batchYear === startFilter?.batchYear);

  // Changing the cycle, batch or branch is one more call; the starting filter is already loaded.
  const loaded = useQuery({
    queryKey: ['nominal-roll', 'load', filter.cycleId, filter.batchYear, filter.branchId],
    queryFn: () => nominalRollApi.load(filter),
    enabled: screen.data !== undefined && !startsHere,
  });
  const stored: NominalRollData | undefined = startsHere ? screen.data : loaded.data;

  // What is on screen: a freshly generated roll when there is one, otherwise the stored roll.
  const base = draft ?? stored;
  const baseKey = base ? `${base.filter.cycleId}:${base.filter.batchYear}:${base.filter.branchId}:${base.saved}:${draft ? 'draft' : 'stored'}:${base.students.length}` : 'none';
  const [loadedKey, setLoadedKey] = useState('');
  if (loadedKey !== baseKey) {
    setLoadedKey(baseKey);
    setEdits(null);
  }
  const students = edits ?? base?.students ?? [];

  const subjectById = useMemo(() => new Map((base?.subjects ?? []).map((s) => [s.id, s])), [base]);
  const cycle = cycles.find((c) => c.id === base?.filter.cycleId);
  const tickKind = cycle?.term === 'SUPPLEMENTARY' ? 'ARREAR' : 'REGULAR';
  const paperColumns = Math.max(0, ...students.map((s) => s.candidateIds.length));
  const registrations = students.reduce((n, s) => n + s.subjects.length, 0);

  const unsaved = base !== undefined && (base.saved === false || edits !== null);
  const status = unsaved ? 'EDITING' : saved ? 'SAVED' : '';

  const toggle = (studentId: number, subjectId: number) => {
    setSaved(false);
    setEdits(
      students.map((s) => {
        if (s.studentId !== studentId) return s;
        const has = s.subjects.some((x) => x.subjectId === subjectId);
        return {
          ...s,
          subjects: has ? s.subjects.filter((x) => x.subjectId !== subjectId) : [...s.subjects, { subjectId, kind: tickKind, origin: 'MANUAL' }],
        };
      }),
    );
  };

  const auto = useMutation({
    // Use what is actually on screen (the server fills in the batch when none has been chosen yet).
    mutationFn: () => nominalRollApi.auto(base?.filter ?? filter),
    onSuccess: (data) => {
      setDraft(data);
      setChoice((c) => ({ ...c, batchYear: data.filter.batchYear }));
      setErrors([]);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const save = useMutation({
    mutationFn: () =>
      nominalRollApi.save({
        cycleId: base?.filter.cycleId as number,
        batchYear: base?.filter.batchYear as number,
        branchId: base?.filter.branchId as number,
        version: base?.version ?? null,
        students: students.map((s) => ({ studentId: s.studentId, semesterNo: s.semesterNo, subjects: s.subjects })),
      }),
    onSuccess: () => {
      setDraft(null);
      setEdits(null);
      setErrors([]);
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: () => nominalRollApi.exportFile(base?.filter ?? filter),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'nominal-roll.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the roll. Save it first, then try again.']),
  });
  // Adding arrears and improvements from an Excel file.
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<RollImportResult | null>(null);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const runImport = useMutation({
    mutationFn: (dryRun: boolean) => nominalRollApi.importFile(importFile as File, base?.filter ?? filter, dryRun, skipInvalid),
    onSuccess: (result) => {
      setImportResult(result);
      setErrors([]);
      if (result.committed) {
        setDraft(null);
        setEdits(null);
        setSaved(false);
        void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
      }
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const downloadTemplate = useMutation({
    mutationFn: nominalRollApi.importTemplate,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'arrears-import-template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  const busy = auto.isPending || save.isPending || download.isPending || runImport.isPending;
  const canExport = base?.exists === true && base.saved && !unsaved;

  const confirmDiscard = () => !unsaved || window.confirm('Discard your unsaved changes?');
  const change = (next: Partial<NominalRollFilter>) => {
    if (!confirmDiscard()) return;
    setChoice({ ...choice, ...next, ...(next.batchYear === undefined && (next.cycleId !== undefined || next.branchId !== undefined) ? { batchYear: undefined } : {}) });
    setDraft(null);
    setEdits(null);
    setErrors([]);
    setSaved(false);
  };

  let emptyText = '';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Setup → Programmes & Branches first.';
  else if ((base?.batches.length ?? 0) === 0) emptyText = 'There are no students in this programme / branch yet.';
  else if (students.length === 0) {
    emptyText = canEdit
      ? 'No nominal roll has been saved for this cycle, batch and branch yet. Click Auto to build it.'
      : 'No nominal roll has been saved for this cycle, batch and branch yet.';
  }

  return (
    <section aria-label="Nominal roll" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full print:max-h-none print:border-0">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Nominal roll</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        <span className="flex gap-2 normal-case tracking-normal print:hidden">
          <button type="button" disabled={!canExport || busy} onClick={() => download.mutate()} className={`${btn} border-line bg-surface text-fg`} title={canExport ? 'Download the saved roll as an Excel file' : 'Save the roll first to export it'}>
            Export
          </button>
          <button type="button" disabled={students.length === 0} onClick={() => window.print()} className={`${btn} border-line bg-surface text-fg`} title="Print the roll as shown">
            Print
          </button>
        </span>
        {canEdit && (
          <span className="flex gap-2 normal-case tracking-normal print:hidden">
            <button type="button" disabled={busy || base?.filter.batchYear === null || base === undefined} onClick={() => confirmDiscard() && auto.mutate()} className={`${btn} border-line bg-surface text-fg`} title="Build the roll from the students and subjects. Nothing is saved until you click Save.">
              {auto.isPending ? 'Working…' : 'Auto'}
            </button>
            <button type="button" disabled={busy || base?.filter.batchYear === null || base === undefined || unsaved} onClick={() => { setImportOpen(!importOpen); setImportResult(null); }} className={`${btn} border-line bg-surface text-fg`} title={unsaved ? 'Save or cancel your changes first' : 'Add arrear and improvement subjects from an Excel file'}>
              Import arrears
            </button>
            <button type="button" disabled={!unsaved || busy} onClick={() => { setDraft(null); setEdits(null); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!unsaved || busy} onClick={() => save.mutate()} className={`${btn} ${primary}`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </span>
        )}
      </div>

      <div className="min-h-0 pb-2 lg:overflow-y-auto print:overflow-visible">
        <div className="hidden px-3.5 pb-1 pt-3 print:block">
          <h1 className="text-base font-semibold">Nominal roll</h1>
          <p className="text-[13px]">
            {cycle ? cycleLabel(cycle).replace(' (current)', '') : ''} · Batch {base?.filter.batchYear ?? ''} ·{' '}
            {branches.find((b) => b.id === base?.filter.branchId)?.name ?? ''}
          </p>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-5 gap-y-3 border-b border-line px-3.5 py-3 print:hidden">
          <div>
            <label htmlFor="nr-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
            <select id="nr-cycle" className={selectCls} value={filter.cycleId ?? ''} onChange={(e) => change({ cycleId: Number(e.target.value) })}>
              {cycles.length === 0 && <option value="">No exam cycles yet</option>}
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nr-batch" className="mb-0.5 block text-xs text-muted">Batch</label>
            <select id="nr-batch" className={selectCls} value={base?.filter.batchYear ?? ''} onChange={(e) => change({ batchYear: Number(e.target.value) })}>
              {(base?.batches.length ?? 0) === 0 && <option value="">No batches yet</option>}
              {(base?.batches ?? []).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nr-branch" className="mb-0.5 block text-xs text-muted">Programme / branch</label>
            <select id="nr-branch" className={selectCls} value={filter.branchId ?? ''} onChange={(e) => change({ branchId: Number(e.target.value) })}>
              {branches.length === 0 && <option value="">No branches yet</option>}
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.path ? `${b.name} (${b.path})` : b.name}</option>
              ))}
            </select>
          </div>
        </div>

        {importOpen && canEdit && (
          <div className="m-3 rounded border border-line bg-surface-2 px-3.5 py-3 text-[13px] print:hidden">
            <p className="mb-2 text-xs text-muted">
              Upload a workbook with the columns Register no, Subject code, Subject year and Kind (Arrear or Improvement). The subjects are added to the roll of the cycle, batch and branch chosen above.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                aria-label="Excel file of arrear and improvement subjects"
                accept=".xlsx"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] ?? null);
                  setImportResult(null);
                }}
              />
              <button type="button" disabled={busy} onClick={() => downloadTemplate.mutate()} className={`${btn} border-line bg-surface text-fg`}>
                Download template
              </button>
              <button type="button" disabled={importFile === null || busy} onClick={() => runImport.mutate(true)} className={`${btn} border-line bg-surface text-fg`}>
                Check file
              </button>
              <button type="button" disabled={importFile === null || busy || importResult === null || importResult.validRows === importResult.alreadyRegistered || (importResult.errors.length > 0 && !skipInvalid)} onClick={() => runImport.mutate(false)} className={`${btn} ${primary}`}>
                {runImport.isPending ? 'Working…' : 'Add to roll'}
              </button>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={skipInvalid} onChange={(e) => setSkipInvalid(e.target.checked)} />
                Skip rows with errors
              </label>
            </div>
            {importResult && (
              <div className="mt-3" role="status">
                <p>
                  {importResult.committed ? 'Added. ' : importResult.dryRun ? 'Checked. ' : 'Nothing was added. '}
                  {importResult.totalRows} rows · {importResult.validRows} fine ({importResult.alreadyRegistered} already on the roll) · {importResult.errors.length} with errors
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="mt-1.5 max-h-40 list-disc overflow-auto pl-5 text-bad">
                    {importResult.errors.map((e) => (
                      <li key={`${e.row}:${e.message}`}>Row {e.row}: {e.message}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">
              {errors.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {students.length === 0 ? (
          <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
        ) : (
          <fieldset disabled={!canEdit} className="contents">
            <p className="px-3.5 pt-3 text-[12.5px] text-muted">
              {students.length} students · {registrations} registrations
              {base && !base.exists && base.saved === false ? ' · not saved yet' : ''}
              {cycle?.term === 'SUPPLEMENTARY' ? ' · ticks in a supplementary cycle are arrears' : ''}
            </p>
            <div className="overflow-x-auto px-3.5 py-3">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-fg">
                    <th className="px-2 py-1.5 font-bold">S.No</th>
                    <th className="px-2 py-1.5 font-bold">Reg. no.</th>
                    <th className="px-2 py-1.5 font-bold">Student name</th>
                    <th className="px-2 py-1.5 font-bold">Sem</th>
                    {Array.from({ length: paperColumns }, (_, i) => (
                      <th key={i} className="px-2 py-1.5 font-bold">Paper {i + 1}</th>
                    ))}
                    <th className="px-2 py-1.5 font-bold">Other subjects</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => {
                    const extras = s.subjects.filter((x) => !s.candidateIds.includes(x.subjectId));
                    return (
                      <tr key={s.studentId} className="border-t border-line">
                        <td className="px-2 py-1.5">{i + 1}</td>
                        <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo || s.admissionNo}</td>
                        <td className="px-2 py-1.5">{s.name}</td>
                        <td className="px-2 py-1.5">{s.semesterNo}</td>
                        {Array.from({ length: paperColumns }, (_, col) => {
                          const subjectId = s.candidateIds[col];
                          const subject = subjectId === undefined ? undefined : subjectById.get(subjectId);
                          if (!subject) return <td key={col} className="px-2 py-1.5" />;
                          const ticked = s.subjects.some((x) => x.subjectId === subject.id);
                          return (
                            <td key={col} className="px-2 py-1.5">
                              <label className="inline-flex items-center gap-1.5" title={`${subject.name}${subject.subjectType === 'OPTIONAL' ? ' (optional)' : ''}`}>
                                <input type="checkbox" aria-label={`${s.name}: ${subject.code}`} checked={ticked} onChange={() => toggle(s.studentId, subject.id)} />
                                <span className="font-mono text-xs">{subject.code}</span>
                                {subject.subjectType === 'OPTIONAL' && <span className="text-[11px] text-muted">opt.</span>}
                              </label>
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5">
                          {extras.map((x) => (
                            <span key={x.subjectId} className="mr-1.5 inline-flex items-center gap-1 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-xs" title={subjectById.get(x.subjectId)?.name}>
                              <span className="font-mono">{subjectById.get(x.subjectId)?.code ?? x.subjectId}</span>
                              <span className="text-muted">{KIND_LABEL[x.kind]}</span>
                            </span>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </fieldset>
        )}
      </div>
    </section>
  );
}
