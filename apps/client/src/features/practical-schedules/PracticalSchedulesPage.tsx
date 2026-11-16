import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  practicalScheduleSchema,
  sessionLabel,
  type CycleOption,
  type PracticalCoverSetup,
  type PracticalData,
  type PracticalSchedule,
  type PracticalScheduleInput,
  type PracticalScreen,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { PracticalCoverSheet } from './PracticalCoverSheet';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

const blank = (cycleId: number, batchYear: number): PracticalScheduleInput => ({
  cycleId, subjectId: 0, batchYear, section: '', examDate: '', session: 'FORENOON', fromTime: '', toTime: '', venue: '',
  regFrom: '', regTo: '', internalExaminerId: null, externalExaminerId: null, strength: null,
});
const toInput = (s: PracticalSchedule): PracticalScheduleInput => ({
  cycleId: s.cycleId, subjectId: s.subjectId, batchYear: s.batchYear, section: s.section, examDate: s.examDate, session: s.session,
  fromTime: s.fromTime, toTime: s.toTime, venue: s.venue, regFrom: s.regFrom, regTo: s.regTo,
  internalExaminerId: s.internalExaminerId, externalExaminerId: s.externalExaminerId, strength: s.strength,
});

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * Practical Exam Schedules: each sitting of a practical course (date, session, venue, register number range, examiners
 * and strength), with a consolidated Excel report and a printable cover sheet for every sitting.
 */
export default function PracticalSchedulesPage() {
  const { can } = useAccess();
  const canEdit = can('practical-schedules', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [batchFilter, setBatchFilter] = useState<number | null>(null);
  const [branchFilter, setBranchFilter] = useState<number | null>(null);
  const [courseFilter, setCourseFilter] = useState<number | null>(null);
  const [sectionFilter, setSectionFilter] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [form, setForm] = useState<PracticalScheduleInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [covers, setCovers] = useState<{ setup: PracticalCoverSetup; schedules: PracticalSchedule[] } | null>(null);

  const screen = useQuery({ queryKey: ['practical', 'screen'], queryFn: async () => (await api.get<PracticalScreen>('/practical-schedules/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['practical', 'data', cycleId],
    queryFn: async () => (await api.get<PracticalData>('/practical-schedules', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: PracticalData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const staff = screen.data?.staff ?? [];

  const subjects = data?.subjects ?? [];
  const shown = useMemo(
    () =>
      (data?.schedules ?? []).filter(
        (s) =>
          (batchFilter === null || s.batchYear === batchFilter) &&
          (branchFilter === null || s.branchId === branchFilter) &&
          (courseFilter === null || s.subjectId === courseFilter) &&
          (sectionFilter === '' || s.section.toLowerCase() === sectionFilter.toLowerCase()),
      ),
    [data, batchFilter, branchFilter, courseFilter, sectionFilter],
  );

  const store = (result: PracticalData) => {
    queryClient.setQueryData(['practical', 'data', result.cycleId], result);
    if (result.cycleId === startCycle) queryClient.setQueryData(['practical', 'screen'], (old: PracticalScreen | undefined) => (old ? { ...old, ...result } : old));
  };
  const save = useMutation({
    mutationFn: async (input: PracticalScheduleInput) =>
      (editingId === null ? await api.post<PracticalData>('/practical-schedules', input) : await api.put<PracticalData>(`/practical-schedules/${editingId}`, input)).data,
    onSuccess: (result) => {
      store(result);
      setForm(null);
      setEditingId(null);
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete<PracticalData>(`/practical-schedules/${id}`)).data,
    onSuccess: (result) => {
      store(result);
      setForm(null);
      setEditingId(null);
      setPicked(null);
      setErrors([]);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/practical-schedules/export', { params: { cycleId }, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'practical-schedules.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the schedule.']),
  });

  // Printing: show only the cover sheets, then open the print dialog.
  useEffect(() => {
    if (covers === null) return;
    const done = () => setCovers(null);
    window.addEventListener('afterprint', done, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [covers]);
  const printCovers = async (schedules: PracticalSchedule[]) => {
    try {
      setCovers({ setup: (await api.get<PracticalCoverSetup>('/practical-schedules/cover', { params: { cycleId } })).data, schedules });
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const set = <K extends keyof PracticalScheduleInput>(key: K, value: PracticalScheduleInput[K]) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  const cancel = () => {
    setForm(null);
    setEditingId(null);
    setErrors([]);
  };
  const startNew = () => {
    if (cycleId === null) return;
    cancel();
    setSaved(false);
    setPicked(null);
    setForm({ ...blank(cycleId, batchFilter ?? screen.data?.batches[0] ?? new Date().getFullYear()), subjectId: courseFilter ?? 0, section: sectionFilter });
  };
  const pick = (s: PracticalSchedule) => {
    setPicked(s.id);
    setEditingId(s.id);
    setSaved(false);
    setErrors([]);
    setForm(toInput(s));
  };
  const submit = () => {
    if (!form) return;
    const parsed = practicalScheduleSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    save.mutate(parsed.data);
  };
  /** Counts the students in the section and register number range, so the strength can be checked before saving. */
  const recount = async () => {
    if (!form || form.subjectId === 0 || cycleId === null) return;
    try {
      const { strength } = (await api.get<{ strength: number }>('/practical-schedules/count', { params: { ...form, cycleId } })).data;
      set('strength', strength);
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const status = form ? 'EDITING' : saved ? 'SAVED' : '';
  let emptyText = 'No practical sittings match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (subjects.length === 0) emptyText = 'No practical course has registered students in this cycle. Build the nominal roll first.';
  else if ((data?.schedules.length ?? 0) === 0) emptyText = 'No practical sitting has been scheduled yet. Choose New to add one.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="pr-cycle" label="Exam cycle">
            <select id="pr-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setPicked(null), cancel())}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="pr-batch" label="Batch">
            <select id="pr-batch" className={inputCls} value={batchFilter ?? ''} onChange={(e) => setBatchFilter(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {(screen.data?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field id="pr-branch" label="Programme / branch">
            <select id="pr-branch" className={inputCls} value={branchFilter ?? ''} onChange={(e) => setBranchFilter(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {(screen.data?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field id="pr-course" label="Course">
            <select id="pr-course" className={inputCls} value={courseFilter ?? ''} onChange={(e) => setCourseFilter(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {subjects.filter((s) => branchFilter === null || s.branchId === branchFilter).map((s) => <option key={s.subjectId} value={s.subjectId}>{s.code} · {s.name}</option>)}
            </select>
          </Field>
          <Field id="pr-section" label="Section">
            <select id="pr-section" className={inputCls} value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)}>
              <option value="">All</option>
              {(screen.data?.sections ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-label="Sittings" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>Practical sittings</span>
              <span className="flex-1" />
              <span className="flex gap-2 normal-case tracking-normal">
                <button type="button" className={plain} disabled={shown.length === 0 || download.isPending} onClick={() => download.mutate()}>Consolidated report (Excel)</button>
                <button type="button" className={plain} disabled={shown.length === 0} onClick={() => void printCovers(shown)}>Cover sheets ({shown.length})</button>
              </span>
            </div>
            {shown.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full min-w-[900px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['S.No', 'Batch', 'Department', 'Code', 'Course name', 'Section', 'Date', 'Session', 'From', 'To', 'Reg. from', 'Reg. to', 'Internal', 'External', 'Venue', 'Strength'].map((h) => (
                        <th key={h} className="px-2 py-1.5 font-bold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => (
                      <tr key={s.id} aria-selected={picked === s.id} onClick={() => pick(s)} className={`cursor-pointer border-t border-line ${picked === s.id ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                        <td className="px-2 py-1.5">{i + 1}</td>
                        <td className="px-2 py-1.5">{s.batchYear}</td>
                        <td className="px-2 py-1.5">{s.department}</td>
                        <td className="px-2 py-1.5 font-mono text-xs">{s.subjectCode}</td>
                        <td className="px-2 py-1.5">{s.subjectName}</td>
                        <td className="px-2 py-1.5">{s.section}</td>
                        <td className="px-2 py-1.5">{dmy(s.examDate)}</td>
                        <td className="px-2 py-1.5">{sessionLabel(s.session)}</td>
                        <td className="px-2 py-1.5">{s.fromTime}</td>
                        <td className="px-2 py-1.5">{s.toTime}</td>
                        <td className="px-2 py-1.5">{s.regFrom}</td>
                        <td className="px-2 py-1.5">{s.regTo}</td>
                        <td className="px-2 py-1.5">{s.internalName}</td>
                        <td className="px-2 py-1.5">{s.externalName}</td>
                        <td className="px-2 py-1.5">{s.venue}</td>
                        <td className="px-2 py-1.5 text-right">{s.strength}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Sitting" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{editingId === null && form ? 'New sitting' : 'Sitting'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
              {canEdit && !form && <button type="button" onClick={startNew} className={`${btn} ${primary} normal-case tracking-normal`}>New</button>}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {errors.length > 0 && (
                <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                  <b>That could not be done.</b>
                  <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              )}
              {!form && <p className="text-muted">Choose a sitting on the left{canEdit ? ', or New to schedule one' : ''}.</p>}
              {form && (
                <fieldset disabled={save.isPending || !canEdit} className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4 gap-y-3">
                  <div className="col-span-full">
                    <Field id="pr-f-course" label="Course">
                      <select id="pr-f-course" className={inputCls} value={form.subjectId || ''} onChange={(e) => set('subjectId', Number(e.target.value))}>
                        <option value="">Choose…</option>
                        {subjects.map((s) => <option key={s.subjectId} value={s.subjectId}>{s.code} · {s.name} ({s.branch})</option>)}
                      </select>
                    </Field>
                  </div>
                  <Field id="pr-f-batch" label="Batch">
                    <select id="pr-f-batch" className={inputCls} value={form.batchYear} onChange={(e) => set('batchYear', Number(e.target.value))}>
                      {(screen.data?.batches ?? [form.batchYear]).map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </Field>
                  <Field id="pr-f-section" label="Section (blank = all)">
                    <input id="pr-f-section" list="pr-sections" className={inputCls} maxLength={20} value={form.section} onChange={(e) => set('section', e.target.value)} />
                    <datalist id="pr-sections">{(screen.data?.sections ?? []).map((s) => <option key={s} value={s} />)}</datalist>
                  </Field>
                  <Field id="pr-f-date" label="Date"><input id="pr-f-date" type="date" className={inputCls} value={form.examDate} onChange={(e) => set('examDate', e.target.value)} /></Field>
                  <Field id="pr-f-session" label="Session">
                    <select id="pr-f-session" className={inputCls} value={form.session} onChange={(e) => set('session', e.target.value as PracticalScheduleInput['session'])}>
                      {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </Field>
                  <Field id="pr-f-from" label="From"><input id="pr-f-from" type="time" className={inputCls} value={form.fromTime} onChange={(e) => set('fromTime', e.target.value)} /></Field>
                  <Field id="pr-f-to" label="To"><input id="pr-f-to" type="time" className={inputCls} value={form.toTime} onChange={(e) => set('toTime', e.target.value)} /></Field>
                  <div className="col-span-full">
                    <Field id="pr-f-venue" label="Venue"><input id="pr-f-venue" className={inputCls} maxLength={100} value={form.venue} onChange={(e) => set('venue', e.target.value)} /></Field>
                  </div>
                  <Field id="pr-f-regfrom" label="Reg. no. from"><input id="pr-f-regfrom" className={inputCls} maxLength={30} value={form.regFrom} onChange={(e) => set('regFrom', e.target.value)} /></Field>
                  <Field id="pr-f-regto" label="Reg. no. to"><input id="pr-f-regto" className={inputCls} maxLength={30} value={form.regTo} onChange={(e) => set('regTo', e.target.value)} /></Field>
                  <Field id="pr-f-internal" label="Internal examiner">
                    <select id="pr-f-internal" className={inputCls} value={form.internalExaminerId ?? ''} onChange={(e) => set('internalExaminerId', e.target.value === '' ? null : Number(e.target.value))}>
                      <option value="">None</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? `, ${s.designation}` : ''}</option>)}
                    </select>
                  </Field>
                  <Field id="pr-f-external" label="External examiner">
                    <select id="pr-f-external" className={inputCls} value={form.externalExaminerId ?? ''} onChange={(e) => set('externalExaminerId', e.target.value === '' ? null : Number(e.target.value))}>
                      <option value="">None</option>
                      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? `, ${s.designation}` : ''}</option>)}
                    </select>
                  </Field>
                  <Field id="pr-f-strength" label="Strength (blank = count)">
                    <div className="flex gap-2">
                      <AmountInput id="pr-f-strength" decimals={0} className={inputCls} value={form.strength} onChange={(v) => set('strength', v)} />
                      <button type="button" className={plain} onClick={() => void recount()} disabled={form.subjectId === 0}>Count</button>
                    </div>
                  </Field>
                  <div className="col-span-full flex flex-wrap justify-end gap-2">
                    {editingId !== null && (
                      <>
                        <button type="button" className={plain} onClick={() => { const s = data?.schedules.find((x) => x.id === editingId); if (s) void printCovers([s]); }}>Cover sheet</button>
                        {canEdit && (
                          <button type="button" className={`${plain} text-bad`} onClick={() => window.confirm('Remove this sitting?') && remove.mutate(editingId)}>Remove</button>
                        )}
                      </>
                    )}
                    <button type="button" className={plain} onClick={cancel}>Cancel</button>
                    {canEdit && <button type="button" className={`${btn} ${primary}`} onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>}
                  </div>
                </fieldset>
              )}
            </div>
          </section>
        </div>
      </div>

      {covers && (
        <div className="page-application hidden print:block">
          {covers.schedules.map((s) => <PracticalCoverSheet key={s.id} schedule={s} setup={covers.setup} />)}
        </div>
      )}
    </>
  );
}
