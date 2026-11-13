import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CycleOption, NominalRollData, NominalRollFilter, RollStudent } from '@ems/shared';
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
  const busy = auto.isPending || save.isPending;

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
    <section aria-label="Nominal roll" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Nominal roll</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        {canEdit && (
          <span className="flex gap-2 normal-case tracking-normal">
            <button type="button" disabled={busy || base?.filter.batchYear === null || base === undefined} onClick={() => confirmDiscard() && auto.mutate()} className={`${btn} border-line bg-surface text-fg`} title="Build the roll from the students and subjects. Nothing is saved until you click Save.">
              {auto.isPending ? 'Working…' : 'Auto'}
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

      <div className="min-h-0 pb-2 lg:overflow-y-auto">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-5 gap-y-3 border-b border-line px-3.5 py-3">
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
