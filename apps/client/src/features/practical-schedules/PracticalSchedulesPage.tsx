import { useEffect, useMemo, useRef, useState } from 'react';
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
import { branchesOfBatch } from '../../lib/branches';
import { api } from '../../lib/api';
import { errorLines, splitErrors, splitIssues } from '../../lib/errors';
import { FieldError } from '../../components/FieldError';
import { PracticalCoverSheet } from './PracticalCoverSheet';
import { askConfirm } from '../../lib/confirm';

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

/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['subjectId', 'batchYear', 'section', 'examDate', 'session', 'fromTime', 'toTime', 'venue', 'regFrom', 'regTo', 'internalExaminerId', 'externalExaminerId', 'strength']);

function Field({ id, label, error, children }: Readonly<{ id: string; label: string; error?: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
      <FieldError message={error} />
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
  const dialog = useRef<HTMLDialogElement>(null);
  // The department chosen in the sitting dialog; with the batch it narrows the course list.
  const [dialogBranch, setDialogBranch] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [form, setForm] = useState<PracticalScheduleInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [covers, setCovers] = useState<{ setup: PracticalCoverSetup; schedules: PracticalSchedule[] } | null>(null);

  const screen = useQuery({ queryKey: ['practical', 'screen'], queryFn: async () => (await api.get<PracticalScreen>('/practical-schedules/screen')).data });
  const allBranches = useMemo(() => screen.data?.branches ?? [], [screen.data]);
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['practical', 'data', cycleId],
    queryFn: async () => (await api.get<PracticalData>('/practical-schedules', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: PracticalData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const subjects = data?.subjects ?? [];
  const staff = screen.data?.staff ?? [];
  // Examiners for the sitting's department (that of the chosen course, else of the chosen department): internal staff of it;
  // external staff of it too. A person already chosen always stays listed.
  const sittingDepartments = (() => {
    if (!form) return new Set<number>();
    const course = subjects.find((x) => x.subjectId === form.subjectId);
    const rows = course ? [course] : subjects.filter((x) => dialogBranch !== null && x.branchId === dialogBranch);
    return new Set(rows.map((x) => x.departmentId).filter((d): d is number => d !== null));
  })();
  const filtered = sittingDepartments.size > 0;
  const keep = (id: number | null | undefined) => (s: (typeof staff)[number]) => s.id === id;
  const internalStaff = staff.filter((s) => s.category === 'INTERNAL' && (!filtered || (s.departmentId !== null && sittingDepartments.has(s.departmentId)) || keep(form?.internalExaminerId)(s)));
  const externalStaff = staff.filter((s) => s.category === 'EXTERNAL' && (!filtered || (s.departmentId !== null && sittingDepartments.has(s.departmentId)) || keep(form?.externalExaminerId)(s)));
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
      setFieldErrors({});
      setSaved(true);
    },
    onError: (error) => {
      const split = splitErrors(error, FIELD_KEYS);
      setFieldErrors(split.fields);
      setErrors(split.general);
    },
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
    // Editing a field (or one the checks of another depend on) clears its message.
    setFieldErrors((old) => {
      const rest = { ...old };
      delete rest[key];
      if (key === 'regFrom') delete rest.regTo;
      if (key === 'fromTime') delete rest.toTime;
      if (key === 'internalExaminerId') delete rest.externalExaminerId;
      return rest;
    });
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  const cancel = () => {
    setFieldErrors({});
    setForm(null);
    setEditingId(null);
    setErrors([]);
  };
  const startNew = () => {
    if (cycleId === null) return;
    cancel();
    setSaved(false);
    setPicked(null);
    setDialogBranch(branchFilter ?? subjects.find((x) => x.subjectId === courseFilter)?.branchId ?? null);
    setForm({ ...blank(cycleId, batchFilter ?? screen.data?.batches[0] ?? new Date().getFullYear()), subjectId: courseFilter ?? 0, section: sectionFilter });
  };
  const pick = (s: PracticalSchedule) => {
    setPicked(s.id);
    setEditingId(s.id);
    setSaved(false);
    setErrors([]);
    setFieldErrors({});
    setDialogBranch(s.branchId);
    setForm(toInput(s));
  };
  const submit = () => {
    if (!form) return;
    const parsed = practicalScheduleSchema.safeParse(form);
    if (!parsed.success) {
      const split = splitIssues(parsed.error.issues, FIELD_KEYS);
      setFieldErrors(split.fields);
      setErrors(split.general);
      return;
    }
    setFieldErrors({});
    save.mutate(parsed.data);
  };

  // The strength follows the register number range: once both ends are given, count the students in it (after a short pause in typing).
  // The values the sitting opened with do not trigger a count, so a saved strength is not overwritten just by opening it.
  const countedFor = useRef<string | null>(null);
  const rangeKey = form ? [form.subjectId, form.batchYear, form.section, form.regFrom.trim(), form.regTo.trim()].join('|') : null;
  useEffect(() => {
    if (rangeKey === null) {
      countedFor.current = null;
      return;
    }
    if (countedFor.current === null) {
      countedFor.current = rangeKey;
      return;
    }
    if (countedFor.current === rangeKey || !form || form.subjectId === 0 || form.regFrom.trim() === '' || form.regTo.trim() === '' || cycleId === null) return;
    const wanted = rangeKey;
    // Numeric register numbers: the strength is the size of the range (to - from + 1), as soon as it is typed.
    const from = form.regFrom.trim();
    const to = form.regTo.trim();
    if (/^\d+$/.test(from) && /^\d+$/.test(to) && BigInt(to) >= BigInt(from)) {
      countedFor.current = wanted;
      const size = Number(BigInt(to) - BigInt(from) + 1n);
      setForm((f) => (f ? { ...f, strength: size } : f));
      return;
    }
    const snapshot = { ...form, cycleId };
    const timer = setTimeout(() => {
      api
        .get<{ strength: number }>('/practical-schedules/count', { params: snapshot })
        .then(({ data: r }) => {
          countedFor.current = wanted;
          setForm((f) => (f ? { ...f, strength: r.strength } : f));
        })
        .catch(() => undefined);
    }, 400);
    return () => clearTimeout(timer);
  }, [rangeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (form && !el.open) el.showModal();
    if (!form && el.open) el.close();
  }, [form]);
  let emptyText = 'No practical sittings match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (subjects.length === 0) emptyText = 'No practical course has registered students in this cycle. Build the nominal roll first.';
  else if ((data?.schedules.length ?? 0) === 0) emptyText = 'No practical sitting has been scheduled yet. Choose New to add one.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <section aria-label="Practical exam schedule" className="flex min-h-0 flex-1 flex-col rounded border border-line bg-surface">
        <div className="flex min-h-9 shrink-0 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
          <span>Practical exam schedule</span>
          <span className="flex-1" />
          {saved && !form && <StatusBadge>SAVED</StatusBadge>}
          <span className="flex gap-2 normal-case tracking-normal">
            {canEdit && <button type="button" onClick={startNew} className={`${btn} ${primary}`}>New</button>}
            <button type="button" className={plain} disabled={shown.length === 0 || download.isPending} onClick={() => download.mutate()}>Consolidated report (Excel)</button>
            <button type="button" className={plain} disabled={shown.length === 0} onClick={() => void printCovers(shown)}>Cover sheets ({shown.length})</button>
          </span>
        </div>
        {!form && errors.length > 0 && (
          <div role="alert" className="m-3 mb-0 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <ul className="list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}
        <div className="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] items-end gap-3 border-b border-line px-3.5 py-3">
          <Field id="pr-cycle" label="Exam cycle">
            <select id="pr-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setPicked(null), cancel())}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="pr-batch" label="Batch">
            <select
              id="pr-batch"
              className={inputCls}
              value={batchFilter ?? ''}
              onChange={(e) => {
                const next = e.target.value === '' ? null : Number(e.target.value);
                setBatchFilter(next);
                // A branch that is not in the batch chosen goes back to All.
                if (branchFilter !== null && !branchesOfBatch(allBranches, next, screen.data?.batches).some((b) => b.id === branchFilter)) setBranchFilter(null);
              }}
            >
              <option value="">All</option>
              {(screen.data?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field id="pr-branch" label="Programme / branch">
            <select id="pr-branch" className={inputCls} value={branchFilter ?? ''} onChange={(e) => setBranchFilter(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {branchesOfBatch(allBranches, batchFilter, screen.data?.batches).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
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

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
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
          </div>
        </div>
        </section>
      </div>

      <dialog
        ref={dialog}
        onClose={cancel}
        onCancel={(e) => save.isPending && e.preventDefault()}
        className="m-auto max-h-[92vh] w-[min(820px,94vw)] flex-col overflow-hidden rounded border border-line bg-surface p-0 text-fg backdrop:bg-black/40 open:flex print:hidden"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-line bg-tint px-4 py-2 text-xs font-semibold uppercase tracking-wider text-tint-fg">
          <span className="flex-1">{editingId === null ? 'New sitting' : 'Edit sitting'}</span>
          <button type="button" onClick={cancel} aria-label="Close" className="grid size-7 place-items-center rounded hover:bg-surface">✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {errors.length > 0 && (
            <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
              <b>That could not be done.</b>
              <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
            </div>
          )}
          {form && (
            <fieldset disabled={save.isPending || !canEdit} className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4 gap-y-3">
              <div className="col-span-full grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-4 gap-y-3">
                <Field id="pr-f-branch" label="Department">
                  <select
                    id="pr-f-branch"
                    className={inputCls}
                    value={dialogBranch ?? ''}
                    onChange={(e) => {
                      const next = e.target.value === '' ? null : Number(e.target.value);
                      setDialogBranch(next);
                      // A course of another department no longer applies.
                      if (next !== null && subjects.find((x) => x.subjectId === form.subjectId)?.branchId !== next) set('subjectId', 0);
                    }}
                  >
                    <option value="">All departments</option>
                    {branchesOfBatch(allBranches, form.batchYear, screen.data?.batches).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
                <Field id="pr-f-batch" error={fieldErrors.batchYear} label="Batch">
                  <select
                    id="pr-f-batch"
                    className={inputCls}
                    value={form.batchYear}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      set('batchYear', next);
                      // A department that is not in the batch chosen goes back to All departments.
                      if (dialogBranch !== null && !branchesOfBatch(allBranches, next, screen.data?.batches).some((b) => b.id === dialogBranch)) setDialogBranch(null);
                      if (subjects.find((x) => x.subjectId === form.subjectId)?.batchYear !== next) set('subjectId', 0);
                    }}
                  >
                    {(screen.data?.batches ?? [form.batchYear]).map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </Field>
              </div>
              <div className="col-span-full">
                <Field id="pr-f-course" error={fieldErrors.subjectId} label="Course">
                  <select id="pr-f-course" className={`${inputCls} truncate`} value={form.subjectId || ''} onChange={(e) => set('subjectId', Number(e.target.value))}>
                    <option value="">Choose…</option>
                    {subjects
                      .filter((s) => s.subjectId === form.subjectId || ((dialogBranch === null || s.branchId === dialogBranch) && s.batchYear === form.batchYear))
                      .map((s) => <option key={s.subjectId} value={s.subjectId}>{s.code} · {s.name}{dialogBranch === null ? ` (${s.branch})` : ''}</option>)}
                  </select>
                </Field>
              </div>
              <Field id="pr-f-section" error={fieldErrors.section} label="Section (blank = all)">
                <input id="pr-f-section" list="pr-sections" className={inputCls} maxLength={20} value={form.section} onChange={(e) => set('section', e.target.value)} />
                <datalist id="pr-sections">{(screen.data?.sections ?? []).map((s) => <option key={s} value={s} />)}</datalist>
              </Field>
              <Field id="pr-f-date" error={fieldErrors.examDate} label="Date"><input id="pr-f-date" type="date" className={inputCls} value={form.examDate} onChange={(e) => set('examDate', e.target.value)} /></Field>
              <Field id="pr-f-session" error={fieldErrors.session} label="Session">
                <select id="pr-f-session" className={inputCls} value={form.session} onChange={(e) => set('session', e.target.value as PracticalScheduleInput['session'])}>
                  {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <div className="col-span-full grid grid-cols-2 gap-x-4">
                <Field id="pr-f-from" error={fieldErrors.fromTime} label="From"><input id="pr-f-from" type="time" className={inputCls} value={form.fromTime} onChange={(e) => set('fromTime', e.target.value)} /></Field>
                <Field id="pr-f-to" error={fieldErrors.toTime} label="To"><input id="pr-f-to" type="time" className={inputCls} value={form.toTime} onChange={(e) => set('toTime', e.target.value)} /></Field>
              </div>
              <div className="col-span-full">
                <Field id="pr-f-venue" error={fieldErrors.venue} label="Venue"><input id="pr-f-venue" className={inputCls} maxLength={100} value={form.venue} onChange={(e) => set('venue', e.target.value)} /></Field>
              </div>
              <Field id="pr-f-regfrom" error={fieldErrors.regFrom} label="Reg. no. from"><input id="pr-f-regfrom" className={inputCls} maxLength={30} value={form.regFrom} onChange={(e) => set('regFrom', e.target.value)} /></Field>
              <Field id="pr-f-regto" error={fieldErrors.regTo} label="Reg. no. to"><input id="pr-f-regto" className={inputCls} maxLength={30} value={form.regTo} onChange={(e) => set('regTo', e.target.value)} /></Field>
              <Field id="pr-f-internal" error={fieldErrors.internalExaminerId} label="Internal examiner">
                <select id="pr-f-internal" className={inputCls} value={form.internalExaminerId ?? ''} onChange={(e) => set('internalExaminerId', e.target.value === '' ? null : Number(e.target.value))}>
                  <option value="">None</option>
                  {internalStaff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? `, ${s.designation}` : ''}</option>)}
                </select>
              </Field>
              <Field id="pr-f-external" error={fieldErrors.externalExaminerId} label="External examiner">
                <select id="pr-f-external" className={inputCls} value={form.externalExaminerId ?? ''} onChange={(e) => set('externalExaminerId', e.target.value === '' ? null : Number(e.target.value))}>
                  <option value="">None</option>
                  {externalStaff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? `, ${s.designation}` : ''}</option>)}
                </select>
              </Field>
              <Field id="pr-f-strength" error={fieldErrors.strength} label="Strength (blank = count)">
                <AmountInput id="pr-f-strength" decimals={0} className={inputCls} value={form.strength} onChange={(v) => set('strength', v)} />
              </Field>
            </fieldset>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-surface px-4 py-3">
          {editingId !== null && canEdit && (
            <button type="button" className={`${plain} text-bad`} onClick={() => void askConfirm('Remove this sitting?', { danger: true }).then((ok) => ok && remove.mutate(editingId))}>Remove</button>
          )}
          <button type="button" className={plain} onClick={cancel}>Cancel</button>
          {canEdit && <button type="button" className={`${btn} ${primary}`} onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>}
        </div>
      </dialog>

      {covers && (
        <div className="page-application hidden print:block">
          {covers.schedules.map((s) => <PracticalCoverSheet key={s.id} schedule={s} setup={covers.setup} />)}
        </div>
      )}
    </>
  );
}
