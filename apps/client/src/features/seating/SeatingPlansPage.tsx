import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  HALL_FILL_ORDERS,
  SEATING_ARRANGEMENTS,
  SEATING_PATTERNS,
  generateSeating,
  movedSeats,
  orderHalls,
  sessionLabel,
  type CycleOption,
  type ExamSession,
  type HallUse,
  type SavedSeatingPlan,
  type SeatHall,
  type SeatingArrangement,
  type SeatingDate,
  type SeatingKind,
  type SeatingPattern,
  type SeatingResult,
  type SeatingScreen,
  type SeatingSource,
  type HallFillOrder,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { HallPicker } from './HallPicker';
import { SeatingGalley } from './SeatingGalley';
import { SeatingPrint, type SeatingReport } from './SeatingPrint';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
/** Internal tests run within a semester: the year and semester only. */
const semesterLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]}`;
const dmy = (iso: string) => iso.split('-').reverse().join('-');

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

interface Settings {
  pattern: SeatingPattern;
  arrangement: SeatingArrangement;
  hallOrder: HallFillOrder;
  paperOrder: string[];
  hallIds: number[];
}
const DEFAULTS: Settings = { pattern: 'FIT', arrangement: 'NONE', hallOrder: 'AS_SELECTED', paperOrder: [], hallIds: [] };

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/** The saved order, with papers it does not know dropped and new papers added at the end. */
const normalizeOrder = (order: string[], keys: string[]) => [...order.filter((k) => keys.includes(k)), ...keys.filter((k) => !order.includes(k))];

/**
 * Seating Plans: seats the students of an exam session in the chosen halls. The plan is worked out on this screen, so it
 * updates the moment the paper order, pattern, halls or filters change; nothing is stored until Save.
 */
export default function SeatingPlansPage() {
  const { can } = useAccess();
  const canEdit = can('seating-plans', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [kind, setKind] = useState<SeatingKind>('END_SEMESTER');
  const [testId, setTestId] = useState<number | null>(null);
  const [dateChoice, setDateChoice] = useState<string | null>(null);
  const [sessionChoice, setSessionChoice] = useState<ExamSession | null>(null);
  const resetSlot = () => (setDateChoice(null), setSessionChoice(null));
  const [draft, setDraft] = useState<{ key: string; settings: Settings } | null>(null);
  const [history, setHistory] = useState<Settings[]>([]);
  const [auto, setAuto] = useState(true);
  const [ran, setRan] = useState<{ sig: string; result: SeatingResult } | null>(null);
  const [moved, setMoved] = useState<Set<number>>(new Set());
  const [filters, setFilters] = useState({ branch: '', section: '', gender: '' });
  const [pickingHalls, setPickingHalls] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [printing, setPrinting] = useState<SeatingReport | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const screen = useQuery({ queryKey: ['seating', 'screen'], queryFn: async () => (await api.get<SeatingScreen>('/seating-plans/screen')).data });
  const start = screen.data;
  const cycleId = cycleChoice ?? start?.cycleId ?? null;
  // Internal tests list only the regular (end-semester) cycle of each semester; supplementary cycles have no internal tests.
  const cycleOptions = kind === 'INTERNAL_TEST' ? (start?.cycles ?? []).filter((c) => c.term === 'END_SEMESTER') : (start?.cycles ?? []);
  const isStartDates = start !== undefined && cycleId === start.cycleId && kind === 'END_SEMESTER';
  const datesQuery = useQuery({
    queryKey: ['seating', 'dates', cycleId, kind, testId],
    queryFn: async () => (await api.get<SeatingDate[]>('/seating-plans/dates', { params: { cycleId, kind, ...(testId !== null && { testId }) } })).data,
    enabled: start !== undefined && cycleId !== null && !isStartDates,
  });
  const dates: SeatingDate[] = isStartDates ? (start?.dates ?? []) : (datesQuery.data ?? []);
  // The date is typed or picked on its own and the session chosen beside it, as on the original screen. They start on the first exam day.
  const dateValue = dateChoice ?? dates[0]?.date ?? '';
  const sessionsOnDate = dates.filter((d) => d.date === dateValue).map((d) => d.session);
  const session: ExamSession = sessionChoice ?? sessionsOnDate[0] ?? 'FORENOON';
  const slotExists = sessionsOnDate.includes(session);
  const date = dateValue !== '' ? dateValue : null;
  const slot = `${dateValue}|${session}`;
  const examDays = [...new Set(dates.map((d) => d.date))];
  const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const stepDay = (by: number) => {
    const next = examDays[examDays.indexOf(dateValue) + by];
    if (next) chooseSession(() => (setDateChoice(next), setSessionChoice(null)));
  };

  const sourceKey = `${cycleId}|${kind}|${testId ?? 0}|${slot}`;
  const sourceQuery = useQuery({
    queryKey: ['seating', 'source', sourceKey],
    queryFn: async () => (await api.get<SeatingSource>('/seating-plans/source', { params: { cycleId, kind, ...(testId !== null && { testId }), date, session } })).data,
    enabled: cycleId !== null && date !== null && slotExists,
  });
  const source = sourceQuery.data;
  const plan = source?.plan ?? null;
  const locked = plan?.lockedAt != null;

  const halls = useMemo(() => start?.halls ?? [], [start]);
  const hallById = useMemo(() => new Map(halls.map((h) => [h.id, h])), [halls]);
  const paperKeys = useMemo(() => (source?.papers ?? []).map((p) => p.paperKey), [source]);
  const base: Settings = useMemo(
    () => (plan ? { pattern: plan.pattern, arrangement: plan.arrangement, hallOrder: plan.hallOrder, paperOrder: plan.paperOrder, hallIds: plan.hallIds } : DEFAULTS),
    [plan],
  );
  const raw = draft?.key === sourceKey ? draft.settings : base;
  const settings: Settings = useMemo(() => ({ ...raw, paperOrder: normalizeOrder(raw.paperOrder, paperKeys) }), [raw, paperKeys]);
  const dirty = draft?.key === sourceKey;

  const students = useMemo(
    () => (source?.students ?? []).filter((s) => (filters.branch === '' || s.branch === filters.branch) && (filters.section === '' || s.section === filters.section) && (filters.gender === '' || s.gender === filters.gender)),
    [source, filters],
  );
  const studentById = useMemo(() => new Map((source?.students ?? []).map((s) => [s.studentId, s])), [source]);

  const build = (s: Settings): SeatingResult => {
    const chosen = orderHalls(s.hallIds.map((id) => hallById.get(id)).filter((h): h is SeatHall => h !== undefined), s.hallOrder);
    return generateSeating({ paperOrder: s.paperOrder, students, halls: chosen, pattern: s.pattern, arrangement: s.arrangement });
  };
  const sig = JSON.stringify([settings, filters, source?.students.length]);
  const live = useMemo(() => build(settings), [settings, students, hallById]); // eslint-disable-line react-hooks/exhaustive-deps
  const lockedResult = useMemo((): SeatingResult | null => {
    if (!plan || !locked) return null;
    const chosen = orderHalls(plan.hallIds.map((id) => hallById.get(id)).filter((h): h is SeatHall => h !== undefined), plan.hallOrder);
    const uses: HallUse[] = chosen.map((h) => {
      const capacity = h.occupants - h.damagedSeats.length;
      const used = plan.allotments.filter((a) => a.hallId === h.id).length;
      return { hallId: h.id, capacity, used, unused: capacity - used };
    });
    return { allotments: plan.allotments, halls: uses, required: plan.allotments.length, available: uses.reduce((n, u) => n + u.capacity, 0), unseated: [] };
  }, [plan, locked, hallById]);
  const result: SeatingResult = lockedResult ?? (auto ? live : (ran?.result ?? live));
  const stale = !auto && !locked && (ran?.sig ?? '') !== sig;
  const shownHalls = locked
    ? orderHalls((plan?.hallIds ?? []).map((id) => hallById.get(id)).filter((h): h is SeatHall => h !== undefined), plan?.hallOrder ?? 'AS_SELECTED')
    : orderHalls(settings.hallIds.map((id) => hallById.get(id)).filter((h): h is SeatHall => h !== undefined), settings.hallOrder);
  const paperIndex = useMemo(() => new Map(settings.paperOrder.map((k, i) => [k, i])), [settings.paperOrder]);

  /** Any change to the plan's settings: remembered for Undo, and the seats it moved are highlighted for a few seconds. */
  const change = (patch: Partial<Settings>) => {
    if (locked) return;
    const next = { ...settings, ...patch };
    setHistory((h) => [...h.slice(-19), settings]);
    setDraft({ key: sourceKey, settings: next });
    setErrors([]);
    if (auto) {
      setMoved(movedSeats(result.allotments, build(next).allotments));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMoved(new Set()), 5000);
    }
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const undo = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory((h) => h.slice(0, -1));
    setDraft({ key: sourceKey, settings: previous });
    setMoved(new Set());
  };
  const movePaper = (key: string, by: number) => {
    const order = [...settings.paperOrder];
    const i = order.indexOf(key);
    const j = i + by;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j] as string, order[i] as string];
    change({ paperOrder: order });
  };
  const dropOn = (target: string) => {
    if (dragKey === null || dragKey === target) return;
    const order = settings.paperOrder.filter((k) => k !== dragKey);
    order.splice(order.indexOf(target), 0, dragKey);
    change({ paperOrder: order });
    setDragKey(null);
  };

  const resetAll = () => {
    setDraft(null);
    setHistory([]);
    setMoved(new Set());
    setErrors([]);
  };
  const chooseSession = async (next: () => void) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    next();
    resetAll();
    setFilters({ branch: '', section: '', gender: '' });
  };

  const store = (saved: SavedSeatingPlan | null) => {
    queryClient.setQueryData(['seating', 'source', sourceKey], (old: SeatingSource | undefined) => (old ? { ...old, plan: saved } : old));
    setDraft(null);
    setHistory([]);
    setErrors([]);
  };
  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put<SavedSeatingPlan>('/seating-plans', {
          cycleId, kind, testId: kind === 'INTERNAL_TEST' ? testId : null, date, session, pattern: settings.pattern, arrangement: settings.arrangement,
          hallOrder: settings.hallOrder, paperOrder: settings.paperOrder, hallIds: settings.hallIds, allotments: result.allotments,
        })
      ).data,
    onSuccess: store,
    onError: (error) => setErrors(errorLines(error)),
  });
  const lock = useMutation({
    mutationFn: async (on: boolean) => (await api.post<SavedSeatingPlan>(`/seating-plans/${plan?.id}/${on ? 'lock' : 'unlock'}`)).data,
    onSuccess: store,
    onError: (error) => setErrors(errorLines(error)),
  });
  const remove = useMutation({
    mutationFn: async () => api.delete(`/seating-plans/${plan?.id}`),
    onSuccess: () => store(null),
    onError: (error) => setErrors(errorLines(error)),
  });
  const trySave = async () => {
    const filtered = students.length !== (source?.students.length ?? 0);
    if (result.unseated.length > 0 && !(await askConfirm(`${result.unseated.length} student(s) have no seat because the halls are too small. Save anyway?`))) return;
    if (filtered && !(await askConfirm('A filter is on, so only the filtered students will be in this plan. Save anyway?'))) return;
    save.mutate();
  };

  // Printing: show only the report, then open the print dialog.
  useEffect(() => {
    if (printing === null) return;
    const finish = () => setPrinting(null);
    window.addEventListener('afterprint', finish, { once: true });
    const t = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', finish);
    };
  }, [printing]);

  const branchOptions = [...new Set((source?.students ?? []).map((s) => s.branch))].sort();
  const sectionOptions = [...new Set((source?.students ?? []).map((s) => s.section).filter(Boolean))].sort();
  const title = date && session ? `${kind === 'INTERNAL_TEST' ? (testId === null ? 'Internal tests' : (start?.tests.find((t) => t.id === testId)?.name ?? 'Internal test')) : 'End semester exam'} · ${dmy(date)} ${sessionLabel(session)}` : '';
  const status = dirty ? 'EDITING' : locked ? 'LOCKED' : plan ? 'SAVED' : '';
  const splitUp = useMemo(() => {
    const rows = new Map<string, { branch: string; section: string; count: number }[]>();
    for (const s of students) {
      const list = rows.get(s.paperKey) ?? [];
      const row = list.find((r) => r.branch === s.branch && r.section === s.section);
      if (row) row.count++;
      else list.push({ branch: s.branch, section: s.section, count: 1 });
      rows.set(s.paperKey, list);
    }
    return rows;
  }, [students]);
  const paperOf = new Map((source?.papers ?? []).map((p) => [p.paperKey, p]));
  const chairs = students.length;

  let emptyText = 'Choose the exam cycle, date and session.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((start?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (dates.length === 0) emptyText = kind === 'END_SEMESTER' ? 'No exam has a date and session on the Exam Timetable for this cycle yet.' : 'No internal test has a date and session on the Internal Test Timetable yet.';
  else if (!slotExists) emptyText = `No exam is scheduled on ${date ? dmy(date) : 'this date'} (${sessionLabel(session)}). Exam days: ${[...new Set(dates.map((d) => dmy(d.date)))].slice(0, 8).join(', ')}${new Set(dates.map((d) => d.date)).size > 8 ? ', …' : ''}.`;
  else if (source && source.papers.length === 0) emptyText = 'No paper is set for this session.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="sp-kind" label="Exam">
            <select
              id="sp-kind"
              className={inputCls}
              value={kind}
              onChange={(e) =>
                chooseSession(() => {
                  const next = e.target.value as SeatingKind;
                  setKind(next);
                  setTestId(null);
                  // Internal tests belong to a semester: a supplementary cycle gives way to the regular cycle of its semester.
                  const current = (start?.cycles ?? []).find((c) => c.id === cycleId);
                  if (next === 'INTERNAL_TEST' && current?.term === 'SUPPLEMENTARY') {
                    const regular = (start?.cycles ?? []).find((c) => c.term === 'END_SEMESTER' && c.year === current.year && c.semester === current.semester);
                    setCycleChoice(regular?.id ?? (start?.cycles ?? []).find((c) => c.term === 'END_SEMESTER')?.id ?? null);
                  }
                  resetSlot();
                })
              }
            >
              <option value="END_SEMESTER">End semester exam</option>
              <option value="INTERNAL_TEST">Internal test</option>
            </select>
          </Field>
          <Field id="sp-cycle" label={kind === 'INTERNAL_TEST' ? 'Year · semester' : 'Exam cycle'}>
            <select id="sp-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => chooseSession(() => (setCycleChoice(Number(e.target.value)), resetSlot()))}>
              {cycleOptions.length === 0 && <option value="">{kind === 'INTERNAL_TEST' ? 'No semesters yet' : 'No exam cycles yet'}</option>}
              {cycleOptions.map((c) => <option key={c.id} value={c.id}>{kind === 'INTERNAL_TEST' ? semesterLabel(c) : cycleLabel(c)}</option>)}
            </select>
          </Field>
          {kind === 'INTERNAL_TEST' && (
            <Field id="sp-test" label="Test">
              <select id="sp-test" className={inputCls} value={testId ?? ''} onChange={(e) => chooseSession(() => (setTestId(e.target.value === '' ? null : Number(e.target.value)), resetSlot()))}>
                <option value="">All</option>
                {(start?.tests ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
              </select>
            </Field>
          )}
          <Field id="sp-date" label="Examination date">
            <div className="flex gap-1">
              <button type="button" aria-label="Previous exam day" className="rounded border border-line bg-surface px-2 disabled:opacity-40" disabled={examDays.indexOf(dateValue) <= 0} onClick={() => stepDay(-1)}>‹</button>
              <select id="sp-date" className={inputCls} value={dateValue} onChange={(e) => chooseSession(() => (setDateChoice(e.target.value === '' ? null : e.target.value), setSessionChoice(null)))}>
                {examDays.length === 0 && <option value="">No exam days</option>}
                {examDays.map((d) => <option key={d} value={d}>{dmy(d)} ({weekday(d)})</option>)}
              </select>
              <button type="button" aria-label="Next exam day" className="rounded border border-line bg-surface px-2 disabled:opacity-40" disabled={examDays.indexOf(dateValue) < 0 || examDays.indexOf(dateValue) >= examDays.length - 1} onClick={() => stepDay(1)}>›</button>
            </div>
          </Field>
          <Field id="sp-session" label="Session">
            <select id="sp-session" className={inputCls} value={session} disabled={sessionsOnDate.length === 0} onChange={(e) => chooseSession(() => setSessionChoice(e.target.value as ExamSession))}>
              {sessionsOnDate.length === 0 && <option value={session}>{sessionLabel(session)}</option>}
              {sessionsOnDate.map((x) => <option key={x} value={x}>{sessionLabel(x)}</option>)}
            </select>
          </Field>
          <Field id="sp-order" label="Hall order">
            <select id="sp-order" className={inputCls} disabled={locked} value={settings.hallOrder} onChange={(e) => change({ hallOrder: e.target.value as HallFillOrder })}>
              {HALL_FILL_ORDERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded border border-line bg-surface px-3.5 py-2.5 text-[13px]">
          <fieldset className="flex flex-wrap items-center gap-3" disabled={locked}>
            <legend className="sr-only">Seating pattern</legend>
            <span className="text-xs font-semibold uppercase text-muted">Pattern</span>
            {SEATING_PATTERNS.map((p) => (
              <label key={p.value} className="flex items-center gap-1.5">
                {/* One is always ticked: ticking another moves the tick, and the ticked one stays ticked. */}
                <input type="checkbox" checked={settings.pattern === p.value} onChange={() => change({ pattern: p.value })} />
                {p.label}
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-wrap items-center gap-3" disabled={locked}>
            <legend className="sr-only">Seed</legend>
            <span className="text-xs font-semibold uppercase text-muted">Seed</span>
            {SEATING_ARRANGEMENTS.map((a) => (
              <label key={a.value} className="flex items-center gap-1.5">
                <input type="checkbox" checked={settings.arrangement === a.value} onChange={() => change({ arrangement: a.value })} />
                {a.label}
              </label>
            ))}
          </fieldset>
          <span className="flex-1" />
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={auto} onChange={(e) => (setAuto(e.target.checked), setRan(null))} />
            Auto-update
          </label>
          {!auto && <button type="button" className={`${btn} ${stale ? primary : plain}`} onClick={() => setRan({ sig, result: live })}>Run</button>}
          <button type="button" className={plain} disabled={history.length === 0 || locked} onClick={undo}>Undo</button>
          <button type="button" className={plain} disabled={locked || settings.paperOrder.every((k, i) => k === paperKeys[i])} onClick={() => change({ paperOrder: paperKeys })}>Reset order</button>
          <button type="button" className={plain} disabled={locked || source === undefined} onClick={() => setPickingHalls(true)}>Hall selection ({settings.hallIds.length})</button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-xs text-muted">Show only</span>
          <select aria-label="Branch" className="rounded border border-line bg-surface px-2 py-1" value={filters.branch} onChange={(e) => setFilters({ ...filters, branch: e.target.value })}>
            <option value="">All branches</option>
            {branchOptions.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select aria-label="Section" className="rounded border border-line bg-surface px-2 py-1" value={filters.section} onChange={(e) => setFilters({ ...filters, section: e.target.value })}>
            <option value="">All sections</option>
            {sectionOptions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Gender" className="rounded border border-line bg-surface px-2 py-1" value={filters.gender} onChange={(e) => setFilters({ ...filters, gender: e.target.value })}>
            <option value="">Both genders</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
          <span className="flex-1" />
          {status && <StatusBadge>{status}</StatusBadge>}
          {canEdit && (
            <>
              <button type="button" className={`${btn} ${primary}`} disabled={locked || save.isPending || !source || settings.hallIds.length === 0 || result.allotments.length === 0} onClick={trySave}>{save.isPending ? 'Saving…' : 'Save'}</button>
              {plan && <button type="button" className={plain} disabled={lock.isPending || dirty} onClick={() => lock.mutate(!locked)} title={dirty ? 'Save first' : undefined}>{locked ? 'Unlock' : 'Lock'}</button>}
              {plan && !locked && <button type="button" className={`${plain} text-bad`} disabled={remove.isPending} onClick={() => void askConfirm('Delete the saved plan for this session?', { danger: true }).then((ok) => ok && remove.mutate())}>Delete plan</button>}
            </>
          )}
          <button type="button" className={plain} disabled={!plan || dirty} onClick={() => setPrinting('CHARTS')} title={!plan || dirty ? 'Save the plan first' : undefined}>Hall charts</button>
          <button type="button" className={plain} disabled={!plan || dirty} onClick={() => setPrinting('REGISTER')}>Register list</button>
          <button type="button" className={plain} disabled={!plan || dirty} onClick={() => setPrinting('HALL_LISTS')}>Hall-wise lists</button>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}
        {stale && <p role="status" className="rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">Settings changed. Choose Run to update the seating, or switch Auto-update on.</p>}
        {locked && <p role="status" className="rounded bg-tint px-3 py-2 text-[13px]">This plan is locked. Unlock it to change the seating.</p>}

        {!source || source.papers.length === 0 ? (
          <p className="rounded border border-line bg-surface p-4 text-muted">{sourceQuery.isFetching ? 'Loading…' : emptyText}</p>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)]">
            <section aria-label="Question papers" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
              <div className="rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Question papers</div>
              <div className="min-h-0 overflow-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead><tr className="text-left text-xs"><th className="px-2 py-1.5 font-bold">S.No</th><th className="px-2 py-1.5 font-bold">Q.P. code</th><th className="px-2 py-1.5 text-right font-bold">Chairs</th></tr></thead>
                  <tbody>
                    {settings.paperOrder.map((k, i) => (
                      <tr key={k} className="border-t border-line">
                        <td className="px-2 py-1.5">{i + 1}</td>
                        <td className="px-2 py-1.5"><span className="mr-1.5 inline-block h-3 w-3 rounded-sm border border-line align-middle" style={{ background: `hsl(${((paperIndex.get(k) ?? 0) * 67) % 360} 75% 86%)` }} />{paperOf.get(k)?.label}</td>
                        <td className="px-2 py-1.5 text-right">{students.filter((s) => s.paperKey === k).length}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-line font-bold"><td className="px-2 py-1.5" colSpan={2}>Total</td><td className="px-2 py-1.5 text-right">{chairs}</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-label="Split-up" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
              <div className="rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Split-up · drag a paper or use the arrows</div>
              <div className="min-h-0 overflow-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead><tr className="text-left text-xs"><th className="px-2 py-1.5 font-bold">Move</th><th className="px-2 py-1.5 font-bold">Q.P. code / Sub. code</th><th className="px-2 py-1.5 font-bold">Course</th><th className="px-2 py-1.5 font-bold">Sec.</th><th className="px-2 py-1.5 text-right font-bold">Chairs</th></tr></thead>
                  {settings.paperOrder.map((k, i) => (
                    <tbody
                      key={k}
                      draggable={!locked}
                      onDragStart={() => setDragKey(k)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => dropOn(k)}
                      onDragEnd={() => setDragKey(null)}
                      className={`border-t-2 border-line ${dragKey === k ? 'opacity-50' : ''}`}
                    >
                      {(() => {
                        const rows = splitUp.get(k) ?? [{ branch: '', section: '', count: 0 }];
                        // A common paper has one subject record per branch, all with the same code: list each code once.
                        const codes = [...new Set(paperOf.get(k)?.subjects ?? [])].join(', ');
                        return rows.map((r, j) => (
                          <tr key={`${r.branch}-${r.section}`} className="border-t border-line">
                            {j === 0 && (
                              <>
                                <td rowSpan={rows.length} className="px-2 py-1 align-top">
                                  <span className="flex items-center gap-1">
                                    <button type="button" aria-label={`Move ${paperOf.get(k)?.label} up`} className="rounded border border-line px-1.5 text-xs disabled:opacity-40" disabled={locked || i === 0} onClick={() => movePaper(k, -1)}>↑</button>
                                    <button type="button" aria-label={`Move ${paperOf.get(k)?.label} down`} className="rounded border border-line px-1.5 text-xs disabled:opacity-40" disabled={locked || i === settings.paperOrder.length - 1} onClick={() => movePaper(k, 1)}>↓</button>
                                  </span>
                                </td>
                                <td rowSpan={rows.length} className="border-r border-line px-2 py-1 align-top font-mono text-xs">
                                  {paperOf.get(k)?.label} / {codes}
                                </td>
                              </>
                            )}
                            <td className="px-2 py-1">{r.branch}</td>
                            <td className="px-2 py-1">{r.section}</td>
                            <td className="px-2 py-1 text-right">{r.count}</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  ))}
                </table>
              </div>
            </section>

            <section aria-label="Galley" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
              <div className="flex items-center gap-3 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
                <span>Galley</span>
                <span className="flex-1" />
                <span className="normal-case tracking-normal" role="status" aria-label="Seat counts">
                  Required {result.required} · Available {result.available} · Seated {result.allotments.length}
                </span>
              </div>
              <div className="min-h-0 overflow-y-auto p-3">
                {source.clashes > 0 && <p className="mb-2 text-[12.5px] text-muted">{source.clashes} student(s) write more than one paper in this session and are seated once, with the first paper.</p>}
                {result.unseated.length > 0 && (
                  <p role="alert" className="mb-2 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
                    {result.unseated.length} student(s) have no seat: the selected halls are {result.required - result.available > 0 ? `${result.required - result.available} seats short` : 'not enough with this pattern'}.
                  </p>
                )}
                {shownHalls.length === 0 ? (
                  <p className="text-muted">Choose the halls with Hall selection.</p>
                ) : (
                  <SeatingGalley halls={shownHalls} uses={result.halls} allotments={result.allotments} students={studentById} paperIndex={paperIndex} moved={moved} />
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {pickingHalls && (
        <HallPicker
          halls={halls}
          selected={settings.hallIds}
          required={chairs}
          onClose={() => setPickingHalls(false)}
          onSave={(hallIds) => (change({ hallIds }), setPickingHalls(false))}
        />
      )}

      {printing && plan && (
        <div className="page-application hidden print:block">
          <SeatingPrint
            report={printing}
            title={title}
            halls={orderHalls(plan.hallIds.map((id) => hallById.get(id)).filter((h): h is SeatHall => h !== undefined), plan.hallOrder)}
            allotments={plan.allotments}
            students={studentById}
          />
        </div>
      )}
    </>
  );
}
