import { Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CycleOption, NominalRollData, NominalRollFilter, RollImportResult, RollStudent } from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { errorLines } from '../../lib/errors';
import { nominalRollApi } from './api';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
type Term = CycleOption['term'];
type Semester = CycleOption['semester'];
/** What the person picks; the exam cycle is the one held in that year, semester and term. */
interface Choice {
  year?: number;
  semester?: Semester;
  term?: Term;
  batchYear?: number;
  branchId?: number;
}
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

  const [choice, setChoice] = useState<Choice>({});
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<NominalRollData | null>(null);
  const [edits, setEdits] = useState<RollStudent[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // One call for the first view: the filter choices and the saved roll for the starting filter.
  const screen = useQuery({ queryKey: ['nominal-roll', 'screen'], queryFn: nominalRollApi.screen });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);

  // The screen opens on the current exam cycle; the year, semester and term then pick the cycle.
  const startCycle = cycles.find((c) => c.id === screen.data?.filter.cycleId);
  const programmeYears = useMemo(() => screen.data?.academicYears ?? [], [screen.data]);
  const year = choice.year ?? startCycle?.year ?? null;
  const semester: Semester = choice.semester ?? startCycle?.semester ?? 'ODD';
  const term: Term = choice.term ?? startCycle?.term ?? 'END_SEMESTER';
  // Exam-held and batch choices are the academic years created under Programmes & Branches (plus the one in use).
  const withCurrent = (list: number[], current: number | null | undefined) =>
    current != null && !list.includes(current) ? [current, ...list].sort((a, b) => b - a) : list;
  const examYears = withCurrent(programmeYears, year);
  const pickedCycle = cycles.find((c) => c.year === year && c.semester === semester && c.term === term);

  const filter: NominalRollFilter = {
    cycleId: pickedCycle?.id ?? null,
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
  const batchOptions = withCurrent(programmeYears, base?.filter.batchYear);

  const subjectById = useMemo(() => new Map((base?.subjects ?? []).map((s) => [s.id, s])), [base]);
  const cycle = pickedCycle;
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
      setEditing(true);
      setChoice((c) => ({ ...c, batchYear: data.filter.batchYear ?? undefined }));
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
      setEditing(false);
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
  const [optionsOpen, setOptionsOpen] = useState(false);
  const importOpen = optionsOpen;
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
  const change = (next: Choice) => {
    if (!confirmDiscard()) return;
    // A different exam, batch or branch starts from the stored roll; the batch is picked again unless given.
    setChoice({ ...choice, ...next, ...(next.batchYear === undefined ? { batchYear: undefined } : {}) });
    setDraft(null);
    setEdits(null);
    setEditing(false);
    setErrors([]);
    setSaved(false);
  };
  /** Load: drop anything not saved and show the stored roll again. */
  const reload = () => {
    if (!confirmDiscard()) return;
    setDraft(null);
    setEdits(null);
    setEditing(false);
    setErrors([]);
    setSaved(false);
    void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
  };
  let emptyText = '';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (cycles.length > 0 && pickedCycle === undefined) emptyText = `No ${SEMESTER[semester].toLowerCase()} ${TERM[term].toLowerCase()} exam has been set up for ${year ?? 'this year'}. Add it under Setup → Exam Settings first.`;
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
      <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>» Nominal roll processing</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        <span className="flex flex-wrap gap-1.5 normal-case tracking-normal print:hidden">
          {canEdit && (
            <button type="button" disabled={busy || pickedCycle === undefined || base?.filter.batchYear == null} onClick={() => confirmDiscard() && auto.mutate()} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50" title="Build the roll from the batch's students and the subjects of their semester. Nothing is saved until you click Save.">
              {auto.isPending ? 'Working…' : 'Auto'}
            </button>
          )}
          {canEdit && (
            <button type="button" disabled={busy || students.length === 0} onClick={() => setEditing(!editing)} aria-pressed={editing} className={`rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50 ${editing ? 'ring-2 ring-accent' : ''}`} title="Change which subjects each student is registered for">
              Edit
            </button>
          )}
          {canEdit && (
            <button type="button" disabled={!unsaved || busy} onClick={() => save.mutate()} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50" title="Save the roll">
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          )}
          <button type="button" disabled={busy || pickedCycle === undefined || base === undefined} onClick={reload} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50" title="Show the saved roll for these choices (unsaved changes are dropped)">
            Load
          </button>
          <button type="button" disabled={!canExport || busy} onClick={() => download.mutate()} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50" title={canExport ? 'Download the saved roll as an Excel file' : 'Save the roll first to export it'}>
            Export
          </button>
          <button type="button" disabled={students.length === 0} onClick={() => window.print()} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50" title="Print the roll as shown">
            Print
          </button>
          {canEdit && (
            <button type="button" disabled onClick={() => { setOptionsOpen(!optionsOpen); setImportResult(null); }} aria-expanded={optionsOpen} className="rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50 cursor-not-allowed opacity-40 blur-[0.5px]" title="Coming later">
              Options
            </button>
          )}
        </span>
      </div>

      <div className="min-h-0 pb-2 lg:overflow-y-auto print:overflow-visible">
        <div className="hidden px-3.5 pb-1 pt-3 print:block">
          <h1 className="text-base font-semibold">Nominal roll</h1>
          <p className="text-[13px]">
            {cycle ? cycleLabel(cycle).replace(' (current)', '') : ''} · Batch {base?.filter.batchYear ?? ''} ·{' '}
            {branches.find((b) => b.id === base?.filter.branchId)?.name ?? ''}
          </p>
        </div>
        <div className="space-y-2.5 border-b border-line bg-surface-2 px-3.5 py-3 text-[13px] print:hidden">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <label htmlFor="nr-year" className="text-xs font-semibold uppercase text-muted">For the exam held</label>
              <select id="nr-year" className="rounded border border-line bg-surface px-2 py-1" value={year ?? ''} onChange={(e) => change({ year: Number(e.target.value) })}>
                {examYears.length === 0 && <option value="">No academic years yet</option>}
                {examYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <fieldset className="flex items-center gap-3">
              <legend className="sr-only">Semester</legend>
              <span className="text-xs font-semibold uppercase text-muted" aria-hidden>Semester</span>
              {(['ODD', 'EVEN'] as const).map((v) => (
                <label key={v} className="inline-flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={semester === v} onChange={() => semester !== v && change({ semester: v })} />
                  {v === 'ODD' ? 'Odd Semester' : 'Even Semester'}
                </label>
              ))}
            </fieldset>
            <fieldset className="flex items-center gap-3">
              <legend className="sr-only">Term</legend>
              <span className="text-xs font-semibold uppercase text-muted" aria-hidden>Term</span>
              {(['END_SEMESTER', 'SUPPLEMENTARY'] as const).map((v) => (
                <label key={v} className="inline-flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={term === v} onChange={() => term !== v && change({ term: v })} />
                  {v === 'END_SEMESTER' ? 'End Semester' : 'Supplementary'}
                </label>
              ))}
            </fieldset>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <label htmlFor="nr-batch" className="text-xs font-semibold uppercase text-muted">Batch</label>
              <select id="nr-batch" className="rounded border border-line bg-surface px-2 py-1" value={base?.filter.batchYear ?? ''} onChange={(e) => change({ batchYear: Number(e.target.value) })}>
                {batchOptions.length === 0 && <option value="">No academic years yet</option>}
                {batchOptions.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <label htmlFor="nr-branch" className="text-xs font-semibold uppercase text-muted">Major</label>
              <select id="nr-branch" className="min-w-0 max-w-md flex-1 rounded border border-line bg-surface px-2 py-1" value={filter.branchId ?? ''} onChange={(e) => change({ branchId: Number(e.target.value) })}>
                {branches.length === 0 && <option value="">No branches yet</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.path ? `${b.name} (${b.path})` : b.name}</option>
                ))}
              </select>
            </div>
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
          <fieldset disabled={!canEdit || !editing} className="contents">
            <p className="px-3.5 pt-3 text-[12.5px] text-muted">
              {students.length} students · {registrations} registrations
              {students.reduce((n, st) => n + st.subjects.filter((x) => x.kind !== 'REGULAR').length, 0) > 0 ? ` (${students.reduce((n, st) => n + st.subjects.filter((x) => x.kind !== 'REGULAR').length, 0)} arrear)` : ''}
              {base && !base.exists && base.saved === false ? ' · not saved yet' : ''}
              {cycle?.term === 'SUPPLEMENTARY' ? ' · ticks in a supplementary cycle are arrears' : ''}
            </p>
            <div className="overflow-x-auto px-3.5 py-3">
              <table className="w-full border-collapse text-[13px] [&_td]:border [&_td]:border-line [&_th]:border [&_th]:border-line [&_thead]:bg-surface-2">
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
                    // Arrears (and improvements) go on a line of their own under the student; other added subjects stay in the row.
                    const arrears = extras.filter((x) => x.kind !== 'REGULAR');
                    // One line per arrear semester, its papers in the paper columns (wrapping to another line when there are more than the columns).
                    const arrearLines: { sem: number; items: typeof arrears }[] = [];
                    for (const sem of [...new Set(arrears.map((x) => subjectById.get(x.subjectId)?.semesterNo ?? 0))].sort((p, q) => p - q)) {
                      const inSem = arrears.filter((x) => (subjectById.get(x.subjectId)?.semesterNo ?? 0) === sem);
                      for (let at = 0; at < inSem.length; at += Math.max(1, paperColumns)) arrearLines.push({ sem, items: inSem.slice(at, at + Math.max(1, paperColumns)) });
                    }
                    const others = extras.filter((x) => x.kind === 'REGULAR');
                    const chip = (x: (typeof extras)[number]) => (
                      <span key={x.subjectId} className={`mr-1.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs ${x.kind === 'REGULAR' ? 'border-line bg-surface-2' : 'border-warn bg-warn-bg text-warn'}`} title={`${subjectById.get(x.subjectId)?.name ?? ''} · semester ${subjectById.get(x.subjectId)?.semesterNo ?? '?'} · ${KIND_LABEL[x.kind]}`}>
                        {x.kind !== 'REGULAR' && <span className="font-semibold">Sem {subjectById.get(x.subjectId)?.semesterNo ?? '?'}</span>}
                        <span className="font-mono">{subjectById.get(x.subjectId)?.code ?? x.subjectId}</span>
                        <span className={x.kind === 'REGULAR' ? 'text-muted' : 'font-semibold'}>{KIND_LABEL[x.kind]}</span>
                      </span>
                    );
                    return (
                      <Fragment key={s.studentId}>
                      <tr>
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
                                {ticked && s.subjects.find((x) => x.subjectId === subject.id)?.kind !== 'REGULAR' && <span className="rounded border border-warn bg-warn-bg px-1 text-[11px] font-semibold text-warn">{KIND_LABEL[s.subjects.find((x) => x.subjectId === subject.id)?.kind ?? 'ARREAR']}</span>}
                              </label>
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5">{others.map(chip)}</td>
                      </tr>
                      {arrearLines.map((line, n) => (
                        <tr key={`${line.sem}-${n}`} className="bg-warn-bg/40">
                          <td className="px-2 py-1.5" />
                          <td className="px-2 py-1.5" />
                          <td className="px-2 py-1.5 text-xs font-semibold text-warn">{n === 0 || arrearLines[n - 1]?.sem !== line.sem ? 'Arrear' : ''}</td>
                          <td className="px-2 py-1.5 font-semibold text-warn">{line.sem}</td>
                          {Array.from({ length: paperColumns }, (_, col) => {
                            const x = line.items[col];
                            const subject = x === undefined ? undefined : subjectById.get(x.subjectId);
                            if (!x || !subject) return <td key={col} className="px-2 py-1.5" />;
                            return (
                              <td key={col} className="px-2 py-1.5">
                                <label className="inline-flex items-center gap-1.5" title={`${subject.name} · semester ${subject.semesterNo} · ${KIND_LABEL[x.kind]}`}>
                                  <input type="checkbox" aria-label={`${s.name}: arrear ${subject.code}`} checked onChange={() => toggle(s.studentId, subject.id)} />
                                  <span className="font-mono text-xs">{subject.code}</span>
                                  <span className="rounded border border-warn bg-warn-bg px-1 text-[11px] font-semibold text-warn">{KIND_LABEL[x.kind]}</span>
                                </label>
                              </td>
                            );
                          })}
                          <td className="px-2 py-1.5" />
                        </tr>
                      ))}
                      </Fragment>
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
