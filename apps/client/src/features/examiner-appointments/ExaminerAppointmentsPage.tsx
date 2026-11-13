import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAMINER_MODES,
  examinerAppointmentSchema,
  type CycleOption,
  type ExaminerAppointment,
  type ExaminerAppointmentInput,
  type ExaminerData,
  type ExaminerLetter,
  type ExaminerScreen,
  type ExaminerSubject,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { ExaminerLetterSheet } from './ExaminerLetterSheet';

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

type Nature = 'ALL' | 'THEORY' | 'OTHER';
const defaultMode = (s: ExaminerSubject): ExaminerAppointmentInput['mode'] =>
  s.category === 'PRACTICAL' ? 'PRACTICAL' : s.category === 'THEORY_CUM_PRACTICAL' ? 'COMBINED' : 'THEORY';

const blank = (cycleId: number, s: ExaminerSubject): ExaminerAppointmentInput => ({
  cycleId, subjectId: s.subjectId, mode: defaultMode(s), examinerId: 0, refNo: '', letterDate: today(), valuationDate: '', scripts: null,
});
const toInput = (a: ExaminerAppointment): ExaminerAppointmentInput => ({
  cycleId: a.cycleId, subjectId: a.subjectId, mode: a.mode, examinerId: a.examinerId, refNo: a.refNo, letterDate: a.letterDate, valuationDate: a.valuationDate, scripts: a.scripts,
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
 * Examiner Appointments: the subjects students registered for in an exam cycle, each with the examiner(s) appointed to
 * value its answer scripts, the valuation date and the reference number. An appointment can be printed as a letter.
 */
export default function ExaminerAppointmentsPage() {
  const { can } = useAccess();
  const canEdit = can('examiner-appointments', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [boardId, setBoardId] = useState<number | null>(null);
  const [semesterNo, setSemesterNo] = useState<number | null>(null);
  const [nature, setNature] = useState<Nature>('ALL');
  const [subjectChoice, setSubjectChoice] = useState<number | null>(null);
  const [form, setForm] = useState<ExaminerAppointmentInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [examinerFilter, setExaminerFilter] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [printing, setPrinting] = useState<ExaminerLetter | null>(null);

  const screen = useQuery({ queryKey: ['examiners', 'screen'], queryFn: async () => (await api.get<ExaminerScreen>('/examiner-appointments/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['examiners', 'data', cycleId],
    queryFn: async () => (await api.get<ExaminerData>('/examiner-appointments', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: ExaminerData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const examiners = screen.data?.examiners ?? [];

  const shown = useMemo(
    () =>
      (data?.subjects ?? []).filter(
        (s) =>
          (branchId === null || s.branchId === branchId) &&
          (boardId === null || s.boardId === boardId) &&
          (semesterNo === null || s.semesterNo === semesterNo) &&
          (nature === 'ALL' || (nature === 'THEORY') === (s.category === 'THEORY')),
      ),
    [data, branchId, boardId, semesterNo, nature],
  );
  const semesters = [...new Set((data?.subjects ?? []).map((s) => s.semesterNo))].sort((a, b) => a - b);
  const appointmentsOf = (subjectId: number) => (data?.appointments ?? []).filter((a) => a.subjectId === subjectId);
  const subject = shown.find((s) => s.subjectId === subjectChoice) ?? shown[0] ?? null;
  const mine = subject ? appointmentsOf(subject.subjectId) : [];

  const store = (result: ExaminerData) => {
    queryClient.setQueryData(['examiners', 'data', result.cycleId], result);
    if (result.cycleId === startCycle) queryClient.setQueryData(['examiners', 'screen'], (old: ExaminerScreen | undefined) => (old ? { ...old, ...result } : old));
  };
  const save = useMutation({
    mutationFn: async (input: ExaminerAppointmentInput) =>
      (editingId === null ? await api.post<ExaminerData>('/examiner-appointments/appointments', input) : await api.put<ExaminerData>(`/examiner-appointments/appointments/${editingId}`, input)).data,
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
    mutationFn: async (id: number) => (await api.delete<ExaminerData>(`/examiner-appointments/appointments/${id}`)).data,
    onSuccess: (result) => {
      store(result);
      setErrors([]);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  // Printing: show only the letter, then open the print dialog.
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
  const printLetter = async (id: number) => {
    try {
      setPrinting((await api.get<ExaminerLetter>(`/examiner-appointments/appointments/${id}/letter`)).data);
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const set = <K extends keyof ExaminerAppointmentInput>(key: K, value: ExaminerAppointmentInput[K]) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [key]: value } : f));
  };
  const cancel = () => {
    setForm(null);
    setEditingId(null);
    setErrors([]);
  };
  const startNew = () => {
    if (!subject || cycleId === null) return;
    cancel();
    setSaved(false);
    setForm(blank(cycleId, subject));
  };
  const startEdit = (a: ExaminerAppointment) => {
    setErrors([]);
    setSaved(false);
    setEditingId(a.id);
    setForm(toInput(a));
  };
  const submit = () => {
    if (!form) return;
    const parsed = examinerAppointmentSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    save.mutate(parsed.data);
  };

  const visibleExaminers = examiners.filter((e) => e.id === form?.examinerId || `${e.name} ${e.department}`.toLowerCase().includes(examinerFilter.trim().toLowerCase()));
  const status = form ? 'EDITING' : saved ? 'SAVED' : '';

  let emptyText = 'No subjects match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if ((data?.subjects.length ?? 0) === 0) emptyText = 'Nobody has registered for any subject in this cycle yet. Build the nominal roll first.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="ex-cycle" label="Exam cycle">
            <select id="ex-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setSubjectChoice(null), cancel())}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="ex-branch" label="Programme / branch">
            <select id="ex-branch" className={inputCls} value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {(screen.data?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field id="ex-semester" label="Semester">
            <select id="ex-semester" className={inputCls} value={semesterNo ?? ''} onChange={(e) => setSemesterNo(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {semesters.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <Field id="ex-board" label="Board">
            <select id="ex-board" className={inputCls} value={boardId ?? ''} onChange={(e) => setBoardId(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {(screen.data?.boards ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field id="ex-nature" label="Subject type">
            <select id="ex-nature" className={inputCls} value={nature} onChange={(e) => setNature(e.target.value as Nature)}>
              <option value="ALL">All</option>
              <option value="THEORY">Theory</option>
              <option value="OTHER">Non-theory</option>
            </select>
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-label="Subjects" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Subjects</div>
            {shown.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full min-w-[820px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['S.No', 'Course code', 'Mode', 'Course name', 'Scripts', 'Board', 'Val. date', 'Ref. number', 'Examiner', 'Contact'].map((h) => (
                        <th key={h} className="px-2 py-1.5 font-bold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => {
                      const list = appointmentsOf(s.subjectId);
                      const first = list[0];
                      const more = list.length > 1 ? ` (+${list.length - 1})` : '';
                      return (
                        <tr
                          key={s.subjectId}
                          aria-selected={subject?.subjectId === s.subjectId}
                          onClick={() => (setSubjectChoice(s.subjectId), cancel())}
                          className={`cursor-pointer border-t border-line ${subject?.subjectId === s.subjectId ? 'bg-tint' : 'hover:bg-tint/50'}`}
                        >
                          <td className="px-2 py-1.5">{i + 1}</td>
                          <td className="px-2 py-1.5 font-mono text-xs">{s.code}</td>
                          <td className="px-2 py-1.5">{first ? EXAMINER_MODES.find((m) => m.value === first.mode)?.label : ''}</td>
                          <td className="px-2 py-1.5">{s.name}</td>
                          <td className="px-2 py-1.5 text-right">{first?.scripts ?? s.registered}</td>
                          <td className="px-2 py-1.5">{s.board}</td>
                          <td className="px-2 py-1.5">{dmy(first?.valuationDate ?? '')}</td>
                          <td className="px-2 py-1.5">{first?.refNo ?? ''}</td>
                          <td className="px-2 py-1.5">{first ? `${first.examinerName}${more}` : ''}</td>
                          <td className="px-2 py-1.5">{first?.contact ?? ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Appointments" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{subject ? `Examiners · ${subject.code}` : 'Examiners'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
              {canEdit && subject && !form && <button type="button" onClick={startNew} className={`${btn} ${primary} normal-case tracking-normal`}>Appoint examiner</button>}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {!subject && <p className="text-muted">{emptyText}</p>}
              {subject && <p className="mb-2 text-[12.5px] text-muted">{subject.name} · semester {subject.semesterNo} · {subject.registered} students registered</p>}
              {errors.length > 0 && (
                <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                  <b>That could not be done.</b>
                  <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              )}
              {subject && mine.length === 0 && !form && <p className="text-muted">No examiner has been appointed for this subject yet.</p>}
              {mine.map((a) => (
                <div key={a.id} className="mb-2 rounded border border-line px-3 py-2 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{a.examinerName}</b>
                    <span className="text-muted">{a.refNo}</span>
                    <span className="flex-1" />
                    <button type="button" className={plain} onClick={() => void printLetter(a.id)}>Print letter</button>
                    {canEdit && <button type="button" className={plain} onClick={() => startEdit(a)}>Edit</button>}
                    {canEdit && (
                      <button type="button" className={`${plain} text-bad`} onClick={() => window.confirm(`Remove ${a.examinerName} as examiner for ${subject?.code}?`) && remove.mutate(a.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-muted">
                    {EXAMINER_MODES.find((m) => m.value === a.mode)?.label} · valuation {dmy(a.valuationDate) || '—'} · {a.scripts ?? subject?.registered} scripts{a.contact ? ` · ${a.contact}` : ''}
                  </p>
                </div>
              ))}

              {form && (
                <fieldset disabled={save.isPending} className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-4 gap-y-3 rounded border border-line p-3">
                  <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{editingId === null ? 'Appoint examiner' : 'Edit appointment'}</legend>
                  <div className="col-span-full">
                    <Field id="ex-find" label="Find an examiner">
                      <input id="ex-find" className={inputCls} value={examinerFilter} onChange={(e) => setExaminerFilter(e.target.value)} placeholder="Type part of a name or department" />
                    </Field>
                  </div>
                  <div className="col-span-full">
                    <Field id="ex-examiner" label="Examiner">
                      <select id="ex-examiner" className={inputCls} value={form.examinerId || ''} onChange={(e) => set('examinerId', Number(e.target.value))}>
                        <option value="">Choose…</option>
                        {visibleExaminers.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}{e.designation ? `, ${e.designation}` : ''}{e.department ? ` (${e.department})` : ''}
                            {e.valuationUg || e.valuationPg ? ` · Valuation ${[e.valuationUg && 'UG', e.valuationPg && 'PG'].filter(Boolean).join('/')}` : ''}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <Field id="ex-mode" label="Valuation of">
                    <select id="ex-mode" className={inputCls} value={form.mode} onChange={(e) => set('mode', e.target.value as ExaminerAppointmentInput['mode'])}>
                      {EXAMINER_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </Field>
                  <Field id="ex-ref" label="Reference number">
                    <input id="ex-ref" className={inputCls} maxLength={40} value={form.refNo} placeholder={editingId === null ? (data?.nextRefNo ?? '') : ''} onChange={(e) => set('refNo', e.target.value)} />
                  </Field>
                  <Field id="ex-letter" label="Letter date"><input id="ex-letter" type="date" className={inputCls} value={form.letterDate} onChange={(e) => set('letterDate', e.target.value)} /></Field>
                  <Field id="ex-valuation" label="Valuation date"><input id="ex-valuation" type="date" className={inputCls} value={form.valuationDate} onChange={(e) => set('valuationDate', e.target.value)} /></Field>
                  <Field id="ex-scripts" label={`Scripts (blank = all ${subject?.registered ?? ''})`}>
                    <AmountInput id="ex-scripts" decimals={0} className={inputCls} value={form.scripts} onChange={(v) => set('scripts', v)} />
                  </Field>
                  <div className="col-span-full flex justify-end gap-2">
                    <button type="button" className={plain} onClick={cancel}>Cancel</button>
                    <button type="button" className={`${btn} ${primary}`} onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
                  </div>
                </fieldset>
              )}
              {data?.contactHidden && <p className="mt-3 text-[12px] text-muted">Phone numbers are shown only to users with Full access.</p>}
            </div>
          </section>
        </div>
      </div>

      {printing && (
        <div className="page-application hidden print:block">
          <ExaminerLetterSheet letter={printing} />
        </div>
      )}
    </>
  );
}
