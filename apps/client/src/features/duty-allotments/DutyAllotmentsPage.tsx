import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  computeClaims,
  dutyAbstract,
  dutyAllotmentSchema,
  dutyBulkSchema,
  sessionLabel,
  type CycleOption,
  type DutyAllotment,
  type DutyAllotmentInput,
  type DutyData,
  type DutyHallHint,
  type DutyScreen,
  type DutySetup,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { askConfirm } from '../../lib/confirm';
import { errorLines, splitErrors, splitIssues, type SplitErrors } from '../../lib/errors';
import { FieldError } from '../../components/FieldError';
import { ClaimSheet } from './ClaimSheet';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

type View = 'DUTIES' | 'CLAIMS' | 'ABSTRACT';
type StaffKind = 'ALL' | 'INTERNAL' | 'EXTERNAL';

const blank = (cycleId: number): DutyAllotmentInput => ({
  cycleId, rateId: 0, staffId: 0, examDate: '', session: 'FORENOON', hallId: null, subjectId: null, quantity: null,
});
const toInput = (a: DutyAllotment): DutyAllotmentInput => ({
  cycleId: a.cycleId, rateId: a.rateId, staffId: a.staffId, examDate: a.examDate, session: a.session, hallId: a.hallId, subjectId: a.subjectId, quantity: a.quantity,
});

/** Form fields whose validation message is shown beside them ('fromDate' and 'toDate' are the first and last day of a range). */
const FIELD_KEYS = new Set(['staffId', 'rateId', 'examDate', 'session', 'hallId', 'subjectId', 'quantity', 'fromDate', 'toDate']);

/** A range's first and last day are the date fields of the form. */
const toFormFields = (split: SplitErrors): SplitErrors => {
  const fields: Record<string, string> = {};
  for (const [key, message] of Object.entries(split.fields)) {
    const name = key === 'fromDate' ? 'examDate' : key === 'toDate' ? 'rangeTo' : key;
    fields[name] ??= message;
  }
  return { fields, general: split.general };
};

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
 * Exam Duty Allotments: who is on which duty at which date and session, with the claim each person can make and an
 * abstract of the duties. Claims are worked out from the allotments and the rates in Entity Settings, never stored.
 */
export default function DutyAllotmentsPage() {
  const { can } = useAccess();
  const canEdit = can('duty-allotments', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [view, setView] = useState<View>('DUTIES');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dutyFilter, setDutyFilter] = useState<number | null>(null);
  const [staffKind, setStaffKind] = useState<StaffKind>('ALL');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [form, setForm] = useState<DutyAllotmentInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [rangeTo, setRangeTo] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const [sheets, setSheets] = useState<{ setup: DutySetup; claims: ReturnType<typeof computeClaims>['claims'] } | null>(null);

  const screen = useQuery({ queryKey: ['duties', 'screen'], queryFn: async () => (await api.get<DutyScreen>('/duty-allotments/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['duties', 'data', cycleId],
    queryFn: async () => (await api.get<DutyData>('/duty-allotments', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: DutyData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const rates = useMemo(() => screen.data?.rates ?? [], [screen.data]);
  const staff = screen.data?.staff ?? [];

  const shown = useMemo(
    () =>
      (data?.allotments ?? []).filter(
        (a) =>
          (from === '' || a.examDate >= from) &&
          (to === '' || a.examDate <= to) &&
          (dutyFilter === null || a.rateId === dutyFilter) &&
          (staffKind === 'ALL' || (staffKind === 'EXTERNAL') === (a.staffCategory === 'EXTERNAL')) &&
          (search.trim() === '' || a.staffName.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [data, from, to, dutyFilter, staffKind, search],
  );
  const claim = useMemo(() => computeClaims(shown, rates), [shown, rates]);
  const abstract = useMemo(() => dutyAbstract(shown), [shown]);
  const rate = rates.find((r) => r.id === form?.rateId);
  // Halls with a seating plan on the chosen date and session, to suggest for a hall duty.
  const hintQuery = useQuery({
    queryKey: ['duties', 'halls', cycleId, form?.examDate, form?.session],
    queryFn: async () => (await api.get<DutyHallHint[]>('/duty-allotments/halls', { params: { cycleId, date: form?.examDate, session: form?.session } })).data,
    enabled: form !== null && cycleId !== null && form.examDate !== '',
  });
  const hints = hintQuery.data ?? [];
  const uncovered = hints.filter((h) => h.duties === 0);

  const store = (result: DutyData) => {
    queryClient.setQueryData(['duties', 'data', result.cycleId], result);
    if (result.cycleId === startCycle) queryClient.setQueryData(['duties', 'screen'], (old: DutyScreen | undefined) => (old ? { ...old, ...result } : old));
  };
  const done = (result: DutyData, message = '') => {
    store(result);
    setForm(null);
    setEditingId(null);
    setErrors([]);
    setFieldErrors({});
    setNote(message);
    setSaved(true);
  };
  const showSplit = (split: SplitErrors) => {
    setFieldErrors(split.fields);
    setErrors(split.general);
  };
  const save = useMutation({
    mutationFn: async (input: DutyAllotmentInput) => {
      if (editingId !== null) return (await api.put<DutyData>(`/duty-allotments/${editingId}`, input)).data;
      if (rangeTo !== '' && rangeTo !== input.examDate) {
        const result = (await api.post<DutyData & { added: number; skipped: number }>('/duty-allotments/range', { ...input, fromDate: input.examDate, toDate: rangeTo })).data;
        return Object.assign(result, { message: `${result.added} day(s) added${result.skipped > 0 ? `, ${result.skipped} skipped because the person already has a duty then` : ''}.` });
      }
      return (await api.post<DutyData>('/duty-allotments', input)).data;
    },
    onSuccess: (result) => done(result, (result as { message?: string }).message ?? ''),
    onError: (error) => showSplit(toFormFields(splitErrors(error, FIELD_KEYS))),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete<DutyData>(`/duty-allotments/${id}`)).data,
    onSuccess: (result) => {
      done(result);
      setPicked(null);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/duty-allotments/export', { params: { cycleId }, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'exam-duties.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the duties.']),
  });

  // Printing: show only the claim sheets, then open the print dialog.
  useEffect(() => {
    if (sheets === null) return;
    const finish = () => setSheets(null);
    window.addEventListener('afterprint', finish, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [sheets]);
  const printClaims = async () => {
    try {
      setSheets({ setup: (await api.get<DutySetup>('/duty-allotments/setup', { params: { cycleId } })).data, claims: claim.claims });
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const set = <K extends keyof DutyAllotmentInput>(key: K, value: DutyAllotmentInput[K]) => {
    setSaved(false);
    // Editing a field (or the first day, which the last day depends on) clears its message.
    setFieldErrors((old) => {
      const rest = { ...old };
      delete rest[key];
      if (key === 'examDate') delete rest.rangeTo;
      if (key === 'rateId') delete rest.quantity;
      return rest;
    });
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  const cancel = () => {
    setFieldErrors({});
    setForm(null);
    setEditingId(null);
    setRangeTo('');
    setErrors([]);
  };
  const startNew = () => {
    if (cycleId === null) return;
    cancel();
    setNote('');
    setSaved(false);
    setPicked(null);
    setForm({ ...blank(cycleId), rateId: dutyFilter ?? 0 });
  };
  const pick = (a: DutyAllotment) => {
    setPicked(a.id);
    setEditingId(a.id);
    setRangeTo('');
    setSaved(false);
    setNote('');
    setErrors([]);
    setFieldErrors({});
    setForm(toInput(a));
  };
  const submit = () => {
    if (!form) return;
    const range = editingId === null && rangeTo !== '' && rangeTo !== form.examDate;
    const parsed = range ? dutyBulkSchema.safeParse({ ...form, fromDate: form.examDate, toDate: rangeTo }) : dutyAllotmentSchema.safeParse(form);
    if (!parsed.success) {
      showSplit(toFormFields(splitIssues(parsed.error.issues, FIELD_KEYS)));
      return;
    }
    if (rate && rate.unit !== 'DAY' && form.quantity === null) {
      setFieldErrors({ quantity: `${rate.label} is paid per unit, so enter the quantity.` });
      setErrors([]);
      return;
    }
    setFieldErrors({});
    save.mutate(form);
  };

  const status = form ? 'EDITING' : saved ? 'SAVED' : '';
  let emptyText = 'No duties match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if ((data?.allotments.length ?? 0) === 0) emptyText = 'No duty has been allotted yet. Choose New to add one.';

  const tab = (v: View, label: string) => (
    <button type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`${btn} ${view === v ? 'border-brand bg-brand text-brand-fg' : 'border-line bg-surface text-fg'}`}>
      {label}
    </button>
  );

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="du-cycle" label="Exam cycle">
            <select id="du-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setPicked(null), cancel())}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="du-from" label="From"><input id="du-from" type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field id="du-to" label="To"><input id="du-to" type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field id="du-duty" label="Duty">
            <select id="du-duty" className={inputCls} value={dutyFilter ?? ''} onChange={(e) => setDutyFilter(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {rates.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </Field>
          <Field id="du-kind" label="Staff">
            <select id="du-kind" className={inputCls} value={staffKind} onChange={(e) => setStaffKind(e.target.value as StaffKind)}>
              <option value="ALL">All</option>
              <option value="INTERNAL">Internal</option>
              <option value="EXTERNAL">External</option>
            </select>
          </Field>
          <Field id="du-search" label="Name"><input id="du-search" className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Part of a name" /></Field>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          {tab('DUTIES', 'Duties')}
          {tab('CLAIMS', 'Claims')}
          {tab('ABSTRACT', 'Abstract')}
          <span className="flex-1" />
          <button type="button" className={plain} disabled={download.isPending || (data?.allotments.length ?? 0) === 0} onClick={() => download.mutate()}>Export (Excel)</button>
        </div>

        {view === 'DUTIES' && (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section aria-label="Duties" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
              <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Exam duties</div>
              {shown.length === 0 ? (
                <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
              ) : (
                <div className="min-h-0 overflow-auto">
                  <table className="w-full min-w-[720px] border-collapse text-[13px]">
                    <thead>
                      <tr className="text-left text-xs">
                        {['S.No', 'Date', 'Session', 'Duty', 'Hall name', 'Name of the staff', 'Institution', 'Sub. code', 'Quantity'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((a, i) => (
                        <tr key={a.id} aria-selected={picked === a.id} onClick={() => pick(a)} className={`cursor-pointer border-t border-line ${picked === a.id ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                          <td className="px-2 py-1.5">{i + 1}</td>
                          <td className="px-2 py-1.5">{dmy(a.examDate)}</td>
                          <td className="px-2 py-1.5">{sessionLabel(a.session)}</td>
                          <td className="px-2 py-1.5">{a.dutyLabel}</td>
                          <td className="px-2 py-1.5">{a.hallName}</td>
                          <td className="px-2 py-1.5">{a.staffName}</td>
                          <td className="px-2 py-1.5">{a.institution}</td>
                          <td className="px-2 py-1.5">{a.subjectCode}</td>
                          <td className="px-2 py-1.5 text-right">{a.quantity ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-label="Duty" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
              <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
                <span>{editingId === null && form ? 'New duty' : 'Duty'}</span>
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
                {note && <p className="mb-3 rounded bg-tint px-3 py-2 text-[13px]">{note}</p>}
                {!form && <p className="text-muted">Choose a duty on the left{canEdit ? ', or New to allot one' : ''}.</p>}
                {form && (
                  <fieldset disabled={save.isPending || !canEdit} className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4 gap-y-3">
                    <div className="col-span-full">
                      <Field id="du-f-staff" error={fieldErrors.staffId} label="Staff member">
                        <select id="du-f-staff" className={inputCls} value={form.staffId || ''} onChange={(e) => set('staffId', Number(e.target.value))}>
                          <option value="">Choose…</option>
                          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.designation ? `, ${s.designation}` : ''}{s.institution ? ` (${s.institution})` : ''}</option>)}
                        </select>
                      </Field>
                    </div>
                    <div className="col-span-full">
                      <Field id="du-f-duty" error={fieldErrors.rateId} label="Duty">
                        <select id="du-f-duty" className={inputCls} value={form.rateId || ''} onChange={(e) => set('rateId', Number(e.target.value))}>
                          <option value="">Choose…</option>
                          {rates.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                        </select>
                      </Field>
                    </div>
                    <Field id="du-f-date" error={fieldErrors.examDate} label={editingId === null ? 'Date (first day)' : 'Date'}><input id="du-f-date" type="date" className={inputCls} value={form.examDate} onChange={(e) => set('examDate', e.target.value)} /></Field>
                    {editingId === null && (
                      <Field id="du-f-last" error={fieldErrors.rangeTo} label="Last day (optional)">
                        <input id="du-f-last" type="date" className={inputCls} value={rangeTo} onChange={(e) => (setRangeTo(e.target.value), setFieldErrors((old) => { const rest = { ...old }; delete rest.rangeTo; return rest; }))} />
                      </Field>
                    )}
                    <Field id="du-f-session" error={fieldErrors.session} label="Session">
                      <select id="du-f-session" className={inputCls} value={form.session} onChange={(e) => set('session', e.target.value as DutyAllotmentInput['session'])}>
                        {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </Field>
                    <Field id="du-f-hall" error={fieldErrors.hallId} label="Hall">
                      <select id="du-f-hall" className={inputCls} value={form.hallId ?? ''} onChange={(e) => set('hallId', e.target.value === '' ? null : Number(e.target.value))}>
                        <option value="">None</option>
                        {hints.length > 0 && (
                          <optgroup label="Seating plan on this date and session">
                            {hints.map((h) => <option key={h.hallId} value={h.hallId}>{h.name} · {h.seated} students{h.duties === 0 ? ' · no duty yet' : ` · ${h.duties} duty`}</option>)}
                          </optgroup>
                        )}
                        <optgroup label={hints.length > 0 ? 'Other halls' : 'Halls'}>
                          {(screen.data?.halls ?? []).filter((h) => !hints.some((x) => x.hallId === h.id)).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                        </optgroup>
                      </select>
                    </Field>
                    {uncovered.length > 0 && (
                      <p className="col-span-full -mt-1 text-[12.5px] text-muted">
                        Seating plan halls with no duty yet on this date and session: {uncovered.map((h) => h.name).join(', ')}.
                      </p>
                    )}
                    <Field id="du-f-subject" error={fieldErrors.subjectId} label="Subject">
                      <select id="du-f-subject" className={inputCls} value={form.subjectId ?? ''} onChange={(e) => set('subjectId', e.target.value === '' ? null : Number(e.target.value))}>
                        <option value="">None</option>
                        {(screen.data?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                      </select>
                    </Field>
                    <Field id="du-f-qty" error={fieldErrors.quantity} label={rate && rate.unit !== 'DAY' ? 'Quantity (required)' : 'Quantity'}>
                      <AmountInput id="du-f-qty" decimals={0} className={inputCls} value={form.quantity} onChange={(v) => set('quantity', v)} />
                    </Field>
                    <div className="col-span-full flex flex-wrap justify-end gap-2">
                      {editingId !== null && canEdit && (
                        <button type="button" className={`${plain} text-bad`} onClick={() => void askConfirm('Delete this duty?', { danger: true }).then((ok) => ok && remove.mutate(editingId))}>Delete</button>
                      )}
                      <button type="button" className={plain} onClick={cancel}>Cancel</button>
                      {canEdit && <button type="button" className={`${btn} ${primary}`} onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>}
                    </div>
                  </fieldset>
                )}
              </div>
            </section>
          </div>
        )}

        {view === 'CLAIMS' && (
          <section aria-label="Claims" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>Claims</span>
              <span className="flex-1" />
              <button type="button" className={`${plain} normal-case tracking-normal`} disabled={claim.claims.length === 0} onClick={() => void printClaims()}>Print claim sheets ({claim.claims.length})</button>
            </div>
            <div className="min-h-0 overflow-auto px-3.5 py-3">
              {claim.missingRates.length > 0 && (
                <p role="alert" className="mb-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
                  Rate not set for {claim.missingRates.join(', ')}; those duties count as zero. Set the rates under Setup → Institution Settings.
                </p>
              )}
              {claim.claims.length === 0 ? (
                <p className="text-muted">{emptyText}</p>
              ) : (
                <table className="w-full min-w-[520px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['S.No', 'Name of the staff', 'Institution', 'Duties', 'Claim', 'D.A.', 'Total'].map((h) => <th key={h} className={`px-2 py-1.5 font-bold ${['Claim', 'D.A.', 'Total'].includes(h) ? 'text-right' : ''}`}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {claim.claims.map((c, i) => (
                      <tr key={c.staffId} className="border-t border-line">
                        <td className="px-2 py-1.5">{i + 1}</td>
                        <td className="px-2 py-1.5">{c.name}</td>
                        <td className="px-2 py-1.5">{c.institution}</td>
                        <td className="px-2 py-1.5">{c.lines.length}</td>
                        <td className="px-2 py-1.5 text-right">{money(c.claimTotal)}</td>
                        <td className="px-2 py-1.5 text-right">{money(c.allowanceTotal)}</td>
                        <td className="px-2 py-1.5 text-right font-semibold">{money(c.total)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-line font-bold">
                      <td className="px-2 py-1.5" colSpan={6}>All staff</td>
                      <td className="px-2 py-1.5 text-right">{money(claim.grandTotal)}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}

        {view === 'ABSTRACT' && (
          <section aria-label="Abstract" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Abstract of duties</div>
            <div className="min-h-0 overflow-auto px-3.5 py-3">
              {abstract.rows.length === 0 ? (
                <p className="text-muted">{emptyText}</p>
              ) : (
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      <th className="px-2 py-1.5 font-bold">Date</th>
                      <th className="px-2 py-1.5 font-bold">Session</th>
                      {abstract.duties.map((d) => <th key={d} className="px-2 py-1.5 text-right font-bold">{d}</th>)}
                      <th className="px-2 py-1.5 text-right font-bold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {abstract.rows.map((r) => (
                      <tr key={`${r.date}-${r.session}`} className="border-t border-line">
                        <td className="px-2 py-1.5">{dmy(r.date)}</td>
                        <td className="px-2 py-1.5">{sessionLabel(r.session)}</td>
                        {abstract.duties.map((d) => <td key={d} className="px-2 py-1.5 text-right">{r.counts[d] ?? ''}</td>)}
                        <td className="px-2 py-1.5 text-right font-semibold">{r.total}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-line font-bold">
                      <td className="px-2 py-1.5" colSpan={2}>Total</td>
                      {abstract.duties.map((d) => <td key={d} className="px-2 py-1.5 text-right">{abstract.totals[d]}</td>)}
                      <td className="px-2 py-1.5 text-right">{abstract.total}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
      </div>

      {sheets && (
        <div className="page-application hidden print:block">
          {sheets.claims.map((c) => <ClaimSheet key={c.staffId} claim={c} setup={sheets.setup} />)}
        </div>
      )}
    </>
  );
}
