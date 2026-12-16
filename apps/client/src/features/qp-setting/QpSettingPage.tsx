import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  QP_USAGES,
  qpOfferSchema,
  type CycleOption,
  type QpHistory,
  type QpHistoryRow,
  type QpOffer,
  type QpOfferInput,
  type QpOrder,
  type QpSetterOption,
  type QpPaper,
  type QpSettingData,
  type QpSettingScreen,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines, splitErrors, splitIssues } from '../../lib/errors';
import { QpOrderSheet } from './QpOrderSheet';
import { SetterPicker } from './SetterPicker';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const today = () => new Date().toISOString().slice(0, 10);

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

/** Papers with no question paper code yet are told apart by their subject. */
const keyOf = (p: QpPaper): string => p.qpCode || `subject:${p.subjectId}`;

const blankOffer = (cycleId: number, paper: QpPaper, setName: string, refNo: string): QpOfferInput => ({
  cycleId,
  qpCode: paper.qpCode,
  subjectId: paper.subjectId,
  setName,
  setterId: 0,
  refNo,
  letterDate: today(),
  expectedDate: '',
  maxMarks: null,
  setCount: 1,
  schemeCount: 1,
  translation: false,
  receivedDate: '',
  usage: null,
  remarks: '',
  reusedFromId: null,
});

const toInput = (o: QpOffer): QpOfferInput => ({
  cycleId: o.cycleId, qpCode: o.qpCode, subjectId: o.subjectId, setName: o.setName, setterId: o.setterId, refNo: o.refNo,
  letterDate: o.letterDate, expectedDate: o.expectedDate, maxMarks: o.maxMarks, setCount: o.setCount, schemeCount: o.schemeCount,
  translation: o.translation, receivedDate: o.receivedDate, usage: o.usage, remarks: o.remarks, reusedFromId: o.reusedFromId,
});

/** The next set letter for a paper: A, B, C … */
const nextSet = (offers: QpOffer[]) => {
  const used = new Set(offers.map((o) => o.setName.toUpperCase()));
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(65 + i);
    if (!used.has(letter)) return letter;
  }
  return 'Z';
};

/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['setName', 'setterId', 'refNo', 'letterDate', 'expectedDate', 'maxMarks', 'setCount', 'schemeCount', 'receivedDate', 'usage', 'remarks']);

function Field({ id, label, error, children }: Readonly<{ id: string; label: string; error?: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
      {error && <p role="alert" className="mt-0.5 text-xs text-red-700">{error}</p>}
    </div>
  );
}

function HistoryTable({ title, rows, onUse }: Readonly<{ title: string; rows: QpHistoryRow[]; onUse?: (row: QpHistoryRow) => void }>) {
  return (
    <div className="mt-3">
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h4>
      {rows.length === 0 ? (
        <p className="text-[12.5px] text-muted">Nothing in earlier cycles.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-[12.5px]">
            <thead>
              <tr className="text-left text-xs">
                <th className="px-1.5 py-1 font-bold">Cycle</th>
                <th className="px-1.5 py-1 font-bold">Subject</th>
                <th className="px-1.5 py-1 font-bold">Set</th>
                <th className="px-1.5 py-1 font-bold">Setter</th>
                <th className="px-1.5 py-1 font-bold">Received</th>
                <th className="px-1.5 py-1 font-bold">Used</th>
                {onUse && <th />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-1.5 py-1">{r.cycleName}</td>
                  <td className="px-1.5 py-1">{r.subjectCode}</td>
                  <td className="px-1.5 py-1">{r.setName}</td>
                  <td className="px-1.5 py-1">{r.setterName}</td>
                  <td className="px-1.5 py-1">{dmy(r.receivedDate)}</td>
                  <td className="px-1.5 py-1">{QP_USAGES.find((u) => u.value === r.usage)?.label ?? ''}</td>
                  {onUse && (
                    <td className="px-1.5 py-1 text-right">
                      <button type="button" className={plain} onClick={() => onUse(r)}>Use existing</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Question Paper Setting & Receipts: for each paper on the exam timetable, who was asked to set it, when the paper
 * was due and received, and whether it was used. A request can be printed as an appointment order.
 */
export default function QpSettingPage() {
  const { can } = useAccess();
  const canEdit = can('qp-setting-receipts', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [paperCode, setPaperCode] = useState<string | null>(null);
  const [form, setForm] = useState<QpOfferInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [departmentName, setDepartmentName] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [printing, setPrinting] = useState<QpOrder[] | null>(null);

  const screen = useQuery({ queryKey: ['qp-setting', 'screen'], queryFn: async () => (await api.get<QpSettingScreen>('/qp-setting/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['qp-setting', 'data', cycleId],
    queryFn: async () => (await api.get<QpSettingData>('/qp-setting', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: QpSettingData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const setters = screen.data?.setters ?? [];

  const papers = useMemo(() => (data?.papers ?? []).filter((p) => branchId === null || p.branchIds.includes(branchId)), [data, branchId]);
  const offersOf = (code: string) => (data?.offers ?? []).filter((o) => o.qpCode === code);
  const shownPapers = papers.filter((p) => !pending || offersOf(p.qpCode).some((o) => o.receivedDate === '') || offersOf(p.qpCode).length === 0);
  const paper = papers.find((p) => keyOf(p) === paperCode) ?? shownPapers[0] ?? null;
  const offers = paper ? offersOf(paper.qpCode) : [];
  /** Every request of the papers listed (after the course filter): the letters "Print all appointments" prints. */
  const appointed = shownPapers.flatMap((p) => (p.qpCode === '' ? [] : offersOf(p.qpCode)));

  const history = useQuery({
    queryKey: ['qp-setting', 'history', paper?.subjectId, form?.setterId ?? 0, cycleId],
    queryFn: async () =>
      (await api.get<QpHistory>('/qp-setting/history', { params: { subjectId: paper?.subjectId, ...(form?.setterId ? { setterId: form.setterId } : {}), cycleId } })).data,
    enabled: paper !== null,
  });

  const store = (result: QpSettingData) => {
    queryClient.setQueryData(['qp-setting', 'data', result.cycleId], result);
    if (result.cycleId === startCycle) queryClient.setQueryData(['qp-setting', 'screen'], (old: QpSettingScreen | undefined) => (old ? { ...old, ...result } : old));
    void queryClient.invalidateQueries({ queryKey: ['qp-setting', 'history'] });
  };
  const save = useMutation({
    mutationFn: async (input: QpOfferInput) =>
      (editingId === null ? await api.post<QpSettingData>('/qp-setting/offers', input) : await api.put<QpSettingData>(`/qp-setting/offers/${editingId}`, input)).data,
    onSuccess: (result) => {
      store(result);
      setForm(null);
      setEditingId(null);
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => {
      const split = splitErrors(error, FIELD_KEYS);
      setFieldErrors(split.fields);
      setErrors(split.general);
    },
  });
  const remove = useMutation({
    mutationFn: async (id: number) => (await api.delete<QpSettingData>(`/qp-setting/offers/${id}`)).data,
    onSuccess: (result) => {
      store(result);
      setErrors([]);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  // Printing: show only the order, then open the print dialog.
  useEffect(() => {
    if (printing === null) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);
  const printOrders = async (ids: number[]) => {
    try {
      setPrinting(await Promise.all(ids.map(async (id) => (await api.get<QpOrder>(`/qp-setting/offers/${id}/order`)).data)));
    } catch (error) {
      setErrors(errorLines(error));
    }
  };
  const printOrder = (id: number) => printOrders([id]);

  const set = <K extends keyof QpOfferInput>(key: K, value: QpOfferInput[K]) => {
    setSaved(false);
    // Editing a field (or the request date, which the other dates depend on) clears its message.
    setFieldErrors((old) => {
      const rest: Record<string, string> = { ...old };
      delete rest[key];
      if (key === 'letterDate') {
        delete rest.expectedDate;
        delete rest.receivedDate;
      }
      if (key === 'receivedDate') delete rest.usage;
      return rest;
    });
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  /** The subject's own department to start with, if setters can be filtered by it; the user can change it. */
  const startingDepartment = (name: string) => ((screen.data?.departments ?? []).includes(name) ? name : '');
  const startNew = () => {
    if (!paper || cycleId === null) return;
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
    setEditingId(null);
    setDepartmentName(startingDepartment(paper.department));
    setForm(blankOffer(cycleId, paper, nextSet(offers), data?.nextRefNo ?? ''));
  };
  const startEdit = (o: QpOffer) => {
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
    setEditingId(o.id);
    setDepartmentName('');
    setForm(toInput(o));
  };
  const cancel = () => {
    setFieldErrors({});
    setForm(null);
    setEditingId(null);
    setErrors([]);
  };
  /** Starts a request that reuses an earlier paper: the earlier setter and details are filled in. */
  const useExisting = (row: QpHistoryRow) => {
    if (!paper || cycleId === null) return;
    const earlier = history.data?.subject.find((r) => r.id === row.id);
    const base = blankOffer(cycleId, paper, nextSet(offers), data?.nextRefNo ?? '');
    setEditingId(null);
    setErrors([]);
    setFieldErrors({});
    setDepartmentName(startingDepartment(paper.department));
    setForm({ ...base, reusedFromId: row.id, setterId: setters.find((s) => s.name === earlier?.setterName)?.id ?? 0, remarks: `Reused from ${row.cycleName}, set ${row.setName}` });
  };
  const submit = () => {
    if (!form) return;
    const parsed = qpOfferSchema.safeParse(form);
    if (!parsed.success) {
      const split = splitIssues(parsed.error.issues, FIELD_KEYS);
      setFieldErrors(split.fields);
      setErrors(split.general);
      return;
    }
    setFieldErrors({});
    save.mutate(parsed.data);
  };

  const visibleSetters = setters.filter((s) => s.id === form?.setterId || departmentName === '' || s.department === departmentName);
  const chosenSetter: QpSetterOption | undefined = setters.find((s) => s.id === form?.setterId);
  const status = form ? 'EDITING' : saved ? 'SAVED' : '';

  let emptyText = 'No papers match.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if ((data?.papers.length ?? 0) === 0) emptyText = 'No question paper codes are assigned for this cycle yet. Assign them under Exam Preparation → Question Paper Code Assignment first.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="qs-cycle" label="Exam cycle">
            <select id="qs-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setPaperCode(null), cancel())}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => (
                <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
              ))}
            </select>
          </Field>
          <Field id="qs-branch" label="Programme / branch">
            <select id="qs-branch" className={inputCls} value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {(screen.data?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-2 pb-1.5 text-[13px]">
            <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
            Only papers not yet received
          </label>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-label="Papers" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>Question papers</span>
              <span className="flex-1" />
              <button
                type="button"
                className={`${plain} normal-case tracking-normal`}
                disabled={appointed.length === 0 || printing !== null}
                title="Print the appointment letters of every request listed here (all setters of the papers shown)"
                onClick={() => void printOrders(appointed.map((o) => o.id))}
              >
                Print all appointments{appointed.length > 0 ? ` (${appointed.length})` : ''}
              </button>
            </div>
            {shownPapers.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full min-w-[640px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      <th className="px-2 py-1.5 font-bold">S.No</th>
                      <th className="px-2 py-1.5 font-bold">Q.P. code</th>
                      <th className="px-2 py-1.5 font-bold">Subject</th>
                      <th className="px-2 py-1.5 font-bold">Setter</th>
                      <th className="px-2 py-1.5 text-right font-bold">Sets</th>
                      <th className="px-2 py-1.5 text-right font-bold">Schemes</th>
                      <th className="px-2 py-1.5 font-bold">Req.</th>
                      <th className="px-2 py-1.5 font-bold">Exp.</th>
                      <th className="px-2 py-1.5 font-bold">Rec.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownPapers.map((p, i) => {
                      const mine = offersOf(p.qpCode);
                      const first = mine[0];
                      const received = mine.filter((o) => o.receivedDate !== '').length;
                      return (
                        <tr
                          key={keyOf(p)}
                          aria-selected={paper !== null && keyOf(paper) === keyOf(p)}
                          onClick={() => (setPaperCode(keyOf(p)), cancel())}
                          className={`cursor-pointer border-t border-line ${paper !== null && keyOf(paper) === keyOf(p) ? 'bg-tint' : 'hover:bg-tint/50'}`}
                        >
                          <td className="px-2 py-1.5">{i + 1}</td>
                          <td className="px-2 py-1.5 font-mono text-xs">{p.qpCode || <span className="text-muted">none yet</span>}</td>
                          <td className="px-2 py-1.5">{p.code} · {p.name}{p.alsoFor.length > 0 && <span className="text-muted"> (+{p.alsoFor.length})</span>}</td>
                          <td className="px-2 py-1.5">{[...new Set(mine.map((o) => o.setterName))].join(', ')}</td>
                          <td className="px-2 py-1.5 text-right">{mine.length}</td>
                          <td className="px-2 py-1.5 text-right">{mine.reduce((n, o) => n + o.schemeCount, 0)}</td>
                          <td className="px-2 py-1.5">{dmy(first?.letterDate ?? '')}</td>
                          <td className="px-2 py-1.5">{dmy(first?.expectedDate ?? '')}</td>
                          <td className="px-2 py-1.5">{mine.length === 0 ? '' : received === mine.length ? dmy(mine.map((o) => o.receivedDate).sort().at(-1) ?? '') : `${received} of ${mine.length}`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Requests" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{paper ? `Setting · ${paper.code}` : 'Setting'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
              {canEdit && paper && paper.qpCode !== '' && !form && (
                <button type="button" onClick={startNew} className={`${btn} ${primary} normal-case tracking-normal`}>New setting</button>
              )}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {!paper && <p className="text-muted">{emptyText}</p>}
              {paper && (
                <p className="mb-2 text-[12.5px] text-muted">
                  {paper.qpCode || "No Q.P. code yet (set it on the exam schedule)"} · {paper.name} · semester {paper.semesterNo}
                  {paper.alsoFor.length > 0 && ` · also for ${paper.alsoFor.join(', ')}`}
                  {paper.examDate && ` · exam on ${dmy(paper.examDate)}`}
                </p>
              )}

              {errors.length > 0 && (
                <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                  <b>That could not be done.</b>
                  <ul className="mt-1 list-disc pl-5">
                    {errors.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                </div>
              )}

              {paper && offers.length === 0 && !form && <p className="text-muted">No setter has been asked to set this paper yet.</p>}
              {offers.map((o) => (
                <div key={o.id} className="mb-2 rounded border border-line px-3 py-2 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>Set {o.setName}</b>
                    <span>{o.setterName}</span>
                    <span className="text-muted">{o.refNo}</span>
                    <span className="flex-1" />
                    {o.usage && <StatusBadge>{QP_USAGES.find((u) => u.value === o.usage)?.label ?? ''}</StatusBadge>}
                    <button type="button" className={plain} onClick={() => void printOrder(o.id)}>Print appointment</button>
                    {canEdit && (
                      <button type="button" className={plain} disabled title="Mailing is not available yet">Mail this</button>
                    )}
                    {canEdit && <button type="button" className={plain} onClick={() => startEdit(o)}>Edit</button>}
                    {canEdit && (
                      <button
                        type="button"
                        className={`${plain} text-bad`}
                        onClick={() => void askConfirm(`Delete the request to ${o.setterName} for set ${o.setName}?`, { danger: true }).then((ok) => ok && remove.mutate(o.id))}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-muted">
                    Requested {dmy(o.letterDate)} · expected {dmy(o.expectedDate) || '—'} · received {dmy(o.receivedDate) || '—'} · {o.setCount} set(s), {o.schemeCount} scheme(s)
                    {o.translation ? ' · translation' : ''}{o.reusedFromLabel ? ` · reused from ${o.reusedFromLabel}` : ''}
                  </p>
                  {o.remarks && <p className="mt-0.5">{o.remarks}</p>}
                </div>
              ))}

              {form && (
                <fieldset disabled={save.isPending} className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-4 gap-y-3 rounded border border-line p-3">
                  <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{editingId === null ? 'New setting' : 'Edit setting'}</legend>
                  <div className="col-span-full">
                    <Field id="qs-department" label="Board / department">
                      <select id="qs-department" className={inputCls} value={departmentName} onChange={(e) => setDepartmentName(e.target.value)}>
                        <option value="">All</option>
                        {(screen.data?.departments ?? []).map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="col-span-full">
                    <Field id="qs-setter" error={fieldErrors.setterId} label="Question paper setter">
                      <SetterPicker id="qs-setter" setters={visibleSetters} value={form.setterId} onChange={(id) => set('setterId', id)} className={inputCls} />
                    </Field>
                  </div>
                  <div className="col-span-full">
                    <span className="mb-0.5 block text-xs text-muted">Profile</span>
                    <dl aria-label="Setter profile" className="grid min-h-[3.25rem] grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded border border-line bg-surface-2 px-3 py-2 text-[12.5px]">
                      {chosenSetter ? (
                        <>
                          <dt className="text-muted">Staff</dt><dd>{chosenSetter.category === 'EXTERNAL' ? 'External' : 'Internal'}</dd>
                          <dt className="text-muted">Designation</dt><dd>{chosenSetter.designation || '—'}</dd>
                          <dt className="text-muted">Qualification</dt><dd>{chosenSetter.qualification || '—'}</dd>
                          <dt className="text-muted">Department</dt><dd>{chosenSetter.department || '—'}</dd>
                          <dt className="text-muted">Institution</dt><dd>{chosenSetter.institution || '—'}</dd>
                          <dt className="text-muted">Experience</dt><dd>{chosenSetter.yearsOfExperience === null ? '—' : `${chosenSetter.yearsOfExperience} years`}</dd>
                          <dt className="text-muted">Email</dt><dd>{chosenSetter.email || <span className="text-bad">No email address on file</span>}</dd>
                          <dt className="text-muted">Phone</dt><dd>{chosenSetter.phone || '—'}</dd>
                        </>
                      ) : (
                        <p className="col-span-2 text-muted">Choose a setter to see the profile.</p>
                      )}
                    </dl>
                  </div>
                  <Field id="qs-set" error={fieldErrors.setName} label="Set"><input id="qs-set" className={inputCls} maxLength={10} value={form.setName} onChange={(e) => set('setName', e.target.value)} /></Field>
                  <Field id="qs-ref" error={fieldErrors.refNo} label="Reference number">
                    <input id="qs-ref" className={inputCls} maxLength={40} value={form.refNo} placeholder={editingId === null ? (data?.nextRefNo ?? '') : ''} onChange={(e) => set('refNo', e.target.value)} />
                  </Field>
                  <Field id="qs-letter" error={fieldErrors.letterDate} label="Request date"><input id="qs-letter" type="date" className={inputCls} value={form.letterDate} onChange={(e) => set('letterDate', e.target.value)} /></Field>
                  <Field id="qs-expected" error={fieldErrors.expectedDate} label="Expected date"><input id="qs-expected" type="date" min={form.letterDate || undefined} className={inputCls} value={form.expectedDate} onChange={(e) => set('expectedDate', e.target.value)} /></Field>
                  <Field id="qs-max" error={fieldErrors.maxMarks} label="Maximum marks"><AmountInput id="qs-max" decimals={0} className={inputCls} value={form.maxMarks} onChange={(v) => set('maxMarks', v)} /></Field>
                  <Field id="qs-sets" error={fieldErrors.setCount} label="Number of sets"><AmountInput id="qs-sets" decimals={0} className={inputCls} value={form.setCount} onChange={(v) => set('setCount', v ?? 0)} /></Field>
                  <Field id="qs-schemes" error={fieldErrors.schemeCount} label="Number of schemes"><AmountInput id="qs-schemes" decimals={0} className={inputCls} value={form.schemeCount} onChange={(v) => set('schemeCount', v ?? 0)} /></Field>
                  <label className="flex items-center gap-2 self-end pb-1.5 text-[13px]">
                    <input type="checkbox" checked={form.translation} onChange={(e) => set('translation', e.target.checked)} />
                    Translation needed
                  </label>
                  <Field id="qs-received" error={fieldErrors.receivedDate} label="Received on"><input id="qs-received" type="date" min={form.letterDate || undefined} className={inputCls} value={form.receivedDate} onChange={(e) => set('receivedDate', e.target.value)} /></Field>
                  <Field id="qs-usage" error={fieldErrors.usage} label="Used in the exam?">
                    <select id="qs-usage" className={inputCls} value={form.usage ?? ''} onChange={(e) => set('usage', e.target.value === '' ? null : (e.target.value as QpOfferInput['usage']))}>
                      <option value="">Not decided</option>
                      {QP_USAGES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                    </select>
                  </Field>
                  <div className="col-span-full">
                    <Field id="qs-remarks" error={fieldErrors.remarks} label="Remarks"><input id="qs-remarks" className={inputCls} maxLength={300} value={form.remarks} onChange={(e) => set('remarks', e.target.value)} /></Field>
                  </div>
                  <div className="col-span-full flex justify-end gap-2">
                    <button type="button" className={plain} onClick={cancel}>Cancel</button>
                    <button type="button" className={`${btn} ${primary}`} onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
                  </div>
                </fieldset>
              )}

              {paper && history.data && (
                <>
                  <HistoryTable title="This subject in earlier cycles" rows={history.data.subject} onUse={canEdit ? useExisting : undefined} />
                  {form && form.setterId > 0 && <HistoryTable title="This setter in earlier cycles" rows={history.data.setter} />}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {printing && (
        <div className="page-application hidden print:block">
          {printing.map((order, i) => <QpOrderSheet key={`${i}-${order.refNo}`} order={order} />)}
        </div>
      )}
    </>
  );
}
