import { useDeferredValue, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CycleOption,
  NominalRollFilter,
  RegistrationKind,
  RollSubject,
  StudentSubjectsList,
  StudentSubjectsView,
} from '@ems/shared';
import { ChoiceBoxes } from '../../components/ChoiceBoxes';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { errorLines } from '../../lib/errors';
import { studentSubjectsApi } from './api';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const KIND_LABEL: Record<RegistrationKind, string> = { REGULAR: 'Regular', ARREAR: 'Arrear', IMPROVEMENT: 'Improvement' };
const ADD_KINDS = [
  { value: 'ARREAR', label: 'Arrear' },
  { value: 'IMPROVEMENT', label: 'Improvement' },
] as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const smallBtn = 'rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50';
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

interface Entry {
  subjectId: number;
  kind: RegistrationKind;
  origin: 'AUTO' | 'MANUAL';
}

const describe = (s: RollSubject) => `${s.code} · ${s.name}`;
const where = (s: RollSubject) => `${s.academicYear} · Sem ${s.semesterNo}`;

/**
 * Student Subject Changes: pick a student, then edit the subjects they register for, record or cancel a subject
 * swap, and add an arrear or improvement subject. It reads and writes the same stored nominal roll as the roll screen.
 */
export default function StudentSubjectsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('student-subject-changes', 'FULL');

  const [choice, setChoice] = useState<Partial<NominalRollFilter>>({});
  const [studentChoice, setStudentChoice] = useState<number | null>(null);
  const [findStudent, setFindStudent] = useState('');
  const [edits, setEdits] = useState<Entry[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // One call for the first view: the filter choices, the students and the first student's subjects.
  const screen = useQuery({
    queryKey: ['student-subjects', 'screen'],
    queryFn: async () => {
      const data = await studentSubjectsApi.screen();
      if (data.selected) queryClient.setQueryData(['student-subjects', 'view', data.selected.cycleId, data.selected.student.id], data.selected);
      return data;
    },
  });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);

  const filter: NominalRollFilter = {
    cycleId: choice.cycleId ?? screen.data?.filter.cycleId ?? null,
    branchId: choice.branchId ?? screen.data?.filter.branchId ?? null,
    batchYear: choice.batchYear ?? null,
  };
  const start = screen.data?.filter;
  const startsHere =
    screen.data !== undefined &&
    filter.cycleId === start?.cycleId &&
    filter.branchId === start?.branchId &&
    (filter.batchYear === null || filter.batchYear === start?.batchYear);

  // Changing the cycle, batch or branch is one more call; the starting filter is already loaded.
  const listQuery = useQuery({
    queryKey: ['student-subjects', 'list', filter.cycleId, filter.batchYear, filter.branchId],
    queryFn: async () => {
      const data = await studentSubjectsApi.list(filter);
      if (data.selected) queryClient.setQueryData(['student-subjects', 'view', data.selected.cycleId, data.selected.student.id], data.selected);
      return data;
    },
    enabled: screen.data !== undefined && !startsHere,
  });
  const list: StudentSubjectsList | undefined = startsHere ? screen.data : listQuery.data;
  const students = useMemo(() => list?.students ?? [], [list]);
  const shown = useMemo(() => {
    const q = findStudent.trim().toLowerCase();
    return q === '' ? students : students.filter((s) => `${s.name} ${s.registerNo} ${s.admissionNo}`.toLowerCase().includes(q));
  }, [students, findStudent]);

  const cycleId = list?.filter.cycleId ?? filter.cycleId;
  const activeId = studentChoice !== null && students.some((s) => s.id === studentChoice) ? studentChoice : (list?.selected?.student.id ?? null);

  // Choosing another student is one call; the first student's subjects came with the list.
  const viewQuery = useQuery({
    queryKey: ['student-subjects', 'view', cycleId, activeId],
    queryFn: () => studentSubjectsApi.view(cycleId as number, activeId as number),
    enabled: cycleId !== null && activeId !== null,
    staleTime: 15_000,
  });
  const view: StudentSubjectsView | undefined = activeId === null ? undefined : viewQuery.data;

  // What is on screen: the stored registrations, or the edited copy.
  const stored: Entry[] = useMemo(() => (view?.registrations ?? []).map((r) => ({ subjectId: r.subject.id, kind: r.kind, origin: r.origin })), [view]);
  const viewKey = view ? `${view.cycleId}:${view.student.id}:${stored.map((e) => `${e.subjectId}${e.kind}${e.origin}`).join(',')}:${view.changes.map((c) => `${c.id}${c.status}`).join(',')}` : 'none';
  const [loadedKey, setLoadedKey] = useState('');
  if (loadedKey !== viewKey) {
    setLoadedKey(viewKey);
    setEdits(null);
  }
  const entries = edits ?? stored;
  const dirty = edits !== null;
  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';

  const subjectById = useMemo(() => {
    const map = new Map<number, RollSubject>();
    for (const c of view?.candidates ?? []) map.set(c.id, c);
    for (const r of view?.registrations ?? []) map.set(r.subject.id, r.subject);
    for (const c of view?.changes ?? []) {
      map.set(c.actual.id, c.actual);
      map.set(c.changed.id, c.changed);
    }
    return map;
  }, [view]);
  const [added, setAdded] = useState<Map<number, RollSubject>>(new Map());
  const lookup = (id: number) => subjectById.get(id) ?? added.get(id);

  const candidateIds = new Set((view?.candidates ?? []).map((c) => c.id));
  const others = entries.filter((e) => !candidateIds.has(e.subjectId));

  const toggle = (subjectId: number) => {
    setSaved(false);
    const has = entries.some((e) => e.subjectId === subjectId);
    setEdits(has ? entries.filter((e) => e.subjectId !== subjectId) : [...entries, { subjectId, kind: 'REGULAR', origin: 'MANUAL' }]);
  };
  const remove = (subjectId: number) => {
    setSaved(false);
    setEdits(entries.filter((e) => e.subjectId !== subjectId));
  };

  // Panel C and the swap form both search the branch's subjects while typing.
  const [addKind, setAddKind] = useState<'ARREAR' | 'IMPROVEMENT'>('ARREAR');
  const [addQuery, setAddQuery] = useState('');
  const addSearch = useQuery({
    queryKey: ['student-subjects', 'search', cycleId, activeId, useDeferredValue(addQuery)],
    queryFn: () => studentSubjectsApi.search(cycleId as number, activeId as number, addQuery),
    enabled: cycleId !== null && activeId !== null && addQuery.trim().length >= 2,
  });
  const addResults = (addSearch.data ?? []).filter((s) => !entries.some((e) => e.subjectId === s.id));

  const [swapActual, setSwapActual] = useState('');
  const [swapQuery, setSwapQuery] = useState('');
  const [swapTo, setSwapTo] = useState<RollSubject | null>(null);
  const [swapRemarks, setSwapRemarks] = useState('');
  const swapSearch = useQuery({
    queryKey: ['student-subjects', 'search', cycleId, activeId, useDeferredValue(swapQuery)],
    queryFn: () => studentSubjectsApi.search(cycleId as number, activeId as number, swapQuery),
    enabled: cycleId !== null && activeId !== null && swapQuery.trim().length >= 2 && swapTo === null,
  });

  const afterWrite = (result: StudentSubjectsView) => {
    queryClient.setQueryData(['student-subjects', 'view', result.cycleId, result.student.id], result);
    // The Nominal Roll screen shows the same stored roll, so make it reload next time.
    void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
    setEdits(null);
    setErrors([]);
  };
  const save = useMutation({
    mutationFn: () => studentSubjectsApi.save(view?.student.id as number, { cycleId: view?.cycleId as number, subjects: entries }),
    onSuccess: (result) => {
      afterWrite(result);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const record = useMutation({
    mutationFn: () =>
      studentSubjectsApi.recordChange({
        cycleId: view?.cycleId as number,
        studentId: view?.student.id as number,
        actualSubjectId: Number(swapActual),
        changedSubjectId: swapTo?.id as number,
        remarks: swapRemarks,
      }),
    onSuccess: (result) => {
      afterWrite(result);
      setSwapActual('');
      setSwapQuery('');
      setSwapTo(null);
      setSwapRemarks('');
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const cancelChange = useMutation({
    mutationFn: (id: number) => studentSubjectsApi.cancelChange(id),
    onSuccess: (result) => {
      afterWrite(result);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const busy = save.isPending || record.isPending || cancelChange.isPending;

  const confirmDiscard = () => !dirty || window.confirm('Discard your unsaved changes?');
  const pick = (id: number) => {
    if (!confirmDiscard()) return;
    setStudentChoice(id);
    setErrors([]);
    setSaved(false);
    setAddQuery('');
    setSwapQuery('');
    setSwapTo(null);
  };
  const changeFilter = (next: Partial<NominalRollFilter>) => {
    if (!confirmDiscard()) return;
    setChoice({ ...choice, ...next, ...(next.batchYear === undefined && (next.cycleId !== undefined || next.branchId !== undefined) ? { batchYear: undefined } : {}) });
    setStudentChoice(null);
    setErrors([]);
    setSaved(false);
  };

  const swappableIds = [...new Set([...(view?.candidates ?? []).map((c) => c.id), ...entries.map((e) => e.subjectId)])].filter(
    (id) => !(view?.changes ?? []).some((c) => c.status === 'ACTIVE' && c.actual.id === id),
  );

  let emptyText = 'Choose a student on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Setup → Programmes & Branches first.';
  else if (students.length === 0) emptyText = 'There are no students in this batch and branch.';

  return (
    <MasterDetail
      storageKey="student-subject-changes"
      listTitle="Students"
      listCount={students.length}
      list={
        <>
          <div className="grid gap-2 border-b border-line p-2">
            <div>
              <label htmlFor="ss-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
              <select id="ss-cycle" className={selectCls} value={filter.cycleId ?? ''} onChange={(e) => changeFilter({ cycleId: Number(e.target.value) })}>
                {cycles.length === 0 && <option value="">No exam cycles yet</option>}
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ss-batch" className="mb-0.5 block text-xs text-muted">Batch</label>
                <select id="ss-batch" className={selectCls} value={list?.filter.batchYear ?? ''} onChange={(e) => changeFilter({ batchYear: Number(e.target.value) })}>
                  {(list?.batches.length ?? 0) === 0 && <option value="">No batches</option>}
                  {(list?.batches ?? []).map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ss-branch" className="mb-0.5 block text-xs text-muted">Programme / branch</label>
                <select id="ss-branch" className={selectCls} value={filter.branchId ?? ''} onChange={(e) => changeFilter({ branchId: Number(e.target.value) })}>
                  {branches.length === 0 && <option value="">No branches</option>}
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <input
              type="search"
              aria-label="Find a student by register number, admission number or name"
              placeholder="Find by register no. or name"
              value={findStudent}
              onChange={(e) => setFindStudent(e.target.value)}
              className="rounded border border-line bg-surface-2 px-2.5 py-1.5"
            />
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Reg. no.</th>
                  <th className="px-2 py-1.5 font-bold">Student name</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr
                    key={s.id}
                    aria-current={s.id === activeId}
                    onClick={() => pick(s.id)}
                    className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                  >
                    <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo || s.admissionNo}</td>
                    <td className="px-2 py-1.5">
                      <button type="button" onClick={() => pick(s.id)} className="text-left">{s.name}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="p-3 text-muted">{listQuery.isFetching ? 'Loading…' : students.length === 0 ? 'No students.' : 'Nobody matches.'}</p>}
          </div>
        </>
      }
      detailTitle="Student subjects"
      detailStatus={status}
      detailActions={
        canEdit && view ? (
          <>
            <button type="button" disabled={!dirty || busy} onClick={() => setEdits(null)} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || busy} onClick={() => save.mutate()} className={`${btn} ${primary}`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : undefined
      }
    >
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
      {!view ? (
        <p className="p-4 text-muted">{viewQuery.isLoading ? 'Loading…' : emptyText}</p>
      ) : (
        <>
          <p className="px-3.5 pt-3 text-[13px]">
            <b>{view.student.name}</b> · Reg. no. {view.student.registerNo || '—'} · Admission no. {view.student.admissionNo} · Semester {view.semesterNo} · Batch {view.student.batchYear} · {view.student.branch}
            {!view.rollExists && <span className="text-muted"> · not on a saved roll yet: saving adds them to it</span>}
          </p>

          <SectionBar aside={`Semester ${view.semesterNo}`}>A. Registered subjects</SectionBar>
          <fieldset disabled={!canEdit} className="contents">
            <div className="px-3.5 py-3">
              {view.candidates.length === 0 ? (
                <p className="text-[13px] text-muted">No subjects are set up for this student's semester, branch and regulation in {cycles.find((c) => c.id === view.cycleId)?.year ?? 'this year'}.</p>
              ) : (
                <ul className="grid gap-1.5">
                  {view.candidates.map((c) => (
                    <li key={c.id}>
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" aria-label={`Register for ${c.code}`} checked={entries.some((e) => e.subjectId === c.id)} onChange={() => toggle(c.id)} />
                        <span className="font-mono text-xs">{c.code}</span>
                        <span>{c.name}</span>
                        {c.subjectType === 'OPTIONAL' && <span className="text-[11px] text-muted">optional</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {others.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Other subjects:</span>
                  {others.map((e) => {
                    const s = lookup(e.subjectId);
                    return (
                      <span key={e.subjectId} className="inline-flex items-center gap-1.5 rounded border border-line bg-surface-2 px-2 py-0.5 text-xs" title={s ? `${s.name} (${where(s)})` : undefined}>
                        <span className="font-mono">{s?.code ?? e.subjectId}</span>
                        <span className="text-muted">{KIND_LABEL[e.kind]}</span>
                        {canEdit && (
                          <button type="button" aria-label={`Remove ${s?.code ?? e.subjectId}`} onClick={() => remove(e.subjectId)} className="text-bad">
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <SectionBar aside="Saved straight away">B. Subject changes</SectionBar>
            <div className="px-3.5 py-3">
              {view.changes.length === 0 ? (
                <p className="text-[13px] text-muted">No subject changes recorded for this student in this cycle.</p>
              ) : (
                <table className="mb-3 w-full min-w-[480px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs text-fg">
                      <th className="px-2 py-1 font-bold">Actual subject</th>
                      <th className="px-2 py-1 font-bold">Changed subject</th>
                      <th className="px-2 py-1 font-bold">Status</th>
                      <th className="px-2 py-1 font-bold">Remarks</th>
                      <th className="px-2 py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {view.changes.map((c) => (
                      <tr key={c.id} className="border-t border-line">
                        <td className="px-2 py-1">{describe(c.actual)}</td>
                        <td className="px-2 py-1">{describe(c.changed)}</td>
                        <td className="px-2 py-1">{c.status === 'ACTIVE' ? 'Active' : 'Cancelled'}</td>
                        <td className="px-2 py-1">{c.remarks}</td>
                        <td className="px-2 py-1 text-right">
                          {canEdit && c.status === 'ACTIVE' && (
                            <button type="button" disabled={dirty || busy} onClick={() => window.confirm('Cancel this subject change? The original subject goes back on the roll and the replacement comes off.') && cancelChange.mutate(c.id)} className={smallBtn} title={dirty ? 'Save or cancel your changes in section A first' : undefined}>
                              Cancel change
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {canEdit && (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-4 gap-y-2">
                  <div>
                    <label htmlFor="swap-actual" className="mb-0.5 block text-xs text-muted">Subject the student was due to take</label>
                    <select id="swap-actual" className={inputCls} value={swapActual} onChange={(e) => setSwapActual(e.target.value)}>
                      <option value="">Select…</option>
                      {swappableIds.map((id) => (
                        <option key={id} value={id}>{lookup(id) ? describe(lookup(id) as RollSubject) : id}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="swap-to" className="mb-0.5 block text-xs text-muted">Subject taken instead</label>
                    {swapTo ? (
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate rounded border border-line bg-surface-2 px-2.5 py-1.5">{describe(swapTo)}</span>
                        <button type="button" className={smallBtn} onClick={() => setSwapTo(null)}>Change</button>
                      </div>
                    ) : (
                      <input id="swap-to" className={inputCls} placeholder="Type a subject code or name" value={swapQuery} onChange={(e) => setSwapQuery(e.target.value)} />
                    )}
                  </div>
                  <div>
                    <label htmlFor="swap-remarks" className="mb-0.5 block text-xs text-muted">Remarks (optional)</label>
                    <input id="swap-remarks" className={inputCls} maxLength={200} value={swapRemarks} onChange={(e) => setSwapRemarks(e.target.value)} />
                  </div>
                  <div>
                    <button type="button" disabled={dirty || busy || swapActual === '' || swapTo === null} onClick={() => record.mutate()} className={`${btn} border-line bg-surface text-fg`} title={dirty ? 'Save or cancel your changes in section A first' : undefined}>
                      {record.isPending ? 'Recording…' : 'Record change'}
                    </button>
                  </div>
                  {swapTo === null && swapQuery.trim().length >= 2 && (
                    <ul className="col-span-full max-h-44 overflow-auto rounded border border-line">
                      {(swapSearch.data ?? []).map((s) => (
                        <li key={s.id}>
                          <button type="button" onClick={() => setSwapTo(s)} className="flex w-full items-baseline gap-3 border-b border-line px-2.5 py-1.5 text-left text-[13px] hover:bg-surface-2">
                            <span className="font-mono text-xs">{s.code}</span>
                            <span className="flex-1">{s.name}</span>
                            <span className="text-xs text-muted">{where(s)}</span>
                          </button>
                        </li>
                      ))}
                      {(swapSearch.data ?? []).length === 0 && <li className="px-2.5 py-1.5 text-[13px] text-muted">{swapSearch.isFetching ? 'Searching…' : 'No matching subject.'}</li>}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <SectionBar aside="Added with Save">C. Add arrear or improvement subject</SectionBar>
            {canEdit ? (
              <div className="px-3.5 py-3">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-4 gap-y-2">
                  <ChoiceBoxes legend="Add as" options={ADD_KINDS} value={addKind} onChange={setAddKind} />
                  <div>
                    <label htmlFor="add-subject" className="mb-0.5 block text-xs text-muted">Find a subject of this branch (this or an earlier semester)</label>
                    <input id="add-subject" className={inputCls} placeholder="Type a subject code or name" value={addQuery} onChange={(e) => setAddQuery(e.target.value)} />
                  </div>
                </div>
                {addQuery.trim().length >= 2 && (
                  <ul className="mt-2 max-h-52 overflow-auto rounded border border-line">
                    {addResults.map((s) => (
                      <li key={s.id} className="flex items-baseline gap-3 border-b border-line px-2.5 py-1.5 text-[13px]">
                        <span className="font-mono text-xs">{s.code}</span>
                        <span className="flex-1">{s.name}</span>
                        <span className="text-xs text-muted">{where(s)}</span>
                        <button
                          type="button"
                          className={smallBtn}
                          onClick={() => {
                            setAdded(new Map(added).set(s.id, s));
                            setSaved(false);
                            setEdits([...entries, { subjectId: s.id, kind: addKind, origin: 'MANUAL' }]);
                          }}
                        >
                          Add as {addKind === 'ARREAR' ? 'arrear' : 'improvement'}
                        </button>
                      </li>
                    ))}
                    {addResults.length === 0 && <li className="px-2.5 py-1.5 text-[13px] text-muted">{addSearch.isFetching ? 'Searching…' : 'No matching subject that is not already registered.'}</li>}
                  </ul>
                )}
              </div>
            ) : (
              <p className="px-3.5 py-3 text-[13px] text-muted">You have read-only access, so subjects cannot be added.</p>
            )}
          </fieldset>
        </>
      )}
    </MasterDetail>
  );
}
