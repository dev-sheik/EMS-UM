import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  sessionLabel,
  type CycleOption,
  type DummySetup,
  type TestAttendanceData,
  type TestAttendanceScreen,
  type TestAttendanceStudents,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { CoverLabels, TestAttendanceReport } from './TestAttendancePrint';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
/** Internal tests run within a semester: the year and semester, not the end-semester or supplementary exam. */
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * Internal Test Attendance: who was present at each subject of an internal test. Everyone starts as present and the
 * absentees are unticked, as on the hall attendance sheet.
 */
export default function TestAttendancePage() {
  const { can } = useAccess();
  const canEdit = can('internal-test-attendance', 'FULL');
  const queryClient = useQueryClient();

  const [choice, setChoice] = useState<{ cycleId?: number; testId?: number }>({});
  const [date, setDate] = useState('');
  const [session, setSession] = useState('');
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [absent, setAbsent] = useState<Set<number> | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [printing, setPrinting] = useState<{ kind: 'REPORT' | 'LABELS'; setup: DummySetup | null } | null>(null);
  const [hallFilter, setHallFilter] = useState<number | null>(null);

  const screen = useQuery({ queryKey: ['test-attendance', 'screen'], queryFn: async () => (await api.get<TestAttendanceScreen>('/test-attendance/screen')).data });
  const start = screen.data;
  const cycleId = choice.cycleId ?? start?.cycleId ?? null;
  const testId = choice.testId ?? start?.testId ?? null;
  const isStart = start !== undefined && cycleId === start.cycleId && testId === start.testId;
  const loaded = useQuery({
    queryKey: ['test-attendance', 'data', cycleId, testId],
    queryFn: async () => (await api.get<TestAttendanceData>('/test-attendance', { params: { cycleId, testId } })).data,
    enabled: start !== undefined && !isStart && cycleId !== null && testId !== null,
  });
  const data: TestAttendanceData | undefined = isStart ? start : loaded.data;
  const test = start?.tests.find((t) => t.id === testId);

  const papers = useMemo(() => (data?.papers ?? []).filter((p) => (date === '' || p.examDate === date) && (session === '' || p.session === session)), [data, date, session]);
  const paper = papers.find((p) => p.subjectId === subjectId) ?? papers[0] ?? null;

  const studentsQuery = useQuery({
    queryKey: ['test-attendance', 'students', cycleId, testId, paper?.subjectId],
    queryFn: async () => (await api.get<TestAttendanceStudents>('/test-attendance/students', { params: { cycleId, testId, subjectId: paper?.subjectId } })).data,
    enabled: paper !== null && cycleId !== null && testId !== null,
  });
  const saved0 = useMemo(() => new Set((studentsQuery.data?.students ?? []).filter((s) => !s.present).map((s) => s.studentId)), [studentsQuery.data]);
  const absentNow = absent ?? saved0;
  // The whole subject is what is saved; a hall filter only narrows what is shown, counted and printed.
  const all = useMemo(() => (studentsQuery.data?.students ?? []).map((s) => ({ ...s, present: !absentNow.has(s.studentId) })), [studentsQuery.data, absentNow]);
  // Only the halls where this subject's students are seated, not every hall of the session's plan.
  const halls = (studentsQuery.data?.halls ?? []).filter((h) => all.some((s) => s.hallId === h.id));
  const hallName = halls.find((h) => h.id === hallFilter)?.name ?? '';
  const students = hallFilter === null ? all : all.filter((s) => s.hallId === hallFilter);
  const absentees = students.filter((s) => !s.present);
  const hasSeats = halls.length > 0;
  const dirty = absent !== null;

  const choose = async (next: typeof choice) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setChoice({ ...choice, ...next });
    setSubjectId(null);
    setHallFilter(null);
    setAbsent(null);
    setErrors([]);
    setSaved(false);
  };
  const choosePaper = async (id: number) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setSubjectId(id);
    setHallFilter(null);
    setAbsent(null);
    setErrors([]);
    setSaved(false);
  };
  const toggle = (id: number) => {
    setSaved(false);
    setAbsent((current) => {
      const next = new Set(current ?? saved0);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const save = useMutation({
    mutationFn: async () =>
      (await api.put<TestAttendanceData>('/test-attendance', { cycleId, testId, subjectId: paper?.subjectId, entries: all.map((s) => ({ studentId: s.studentId, present: s.present })) })).data,
    onSuccess: (result) => {
      if (isStart) queryClient.setQueryData(['test-attendance', 'screen'], (old: TestAttendanceScreen | undefined) => (old ? { ...old, ...result } : old));
      else queryClient.setQueryData(['test-attendance', 'data', cycleId, testId], result);
      void queryClient.invalidateQueries({ queryKey: ['test-attendance', 'students'] });
      setAbsent(null);
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/test-attendance/export', { params: { cycleId, testId, subjectId: paper?.subjectId, ...(hallFilter !== null && { hallId: hallFilter }) }, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'test-attendance.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the attendance.']),
  });

  // Printing: show only the sheets, then open the print dialog.
  useEffect(() => {
    if (printing === null) return;
    const finish = () => setPrinting(null);
    window.addEventListener('afterprint', finish, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [printing]);
  const print = async (kind: 'REPORT' | 'LABELS') => {
    try {
      const setup = kind === 'REPORT' ? (await api.get<DummySetup>('/test-attendance/setup', { params: { cycleId } })).data : null;
      setPrinting({ kind, setup });
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const dates = [...new Set((data?.papers ?? []).map((p) => p.examDate))].sort();
  let emptyText = 'No subjects match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((start?.cycles.length ?? 0) === 0) emptyText = 'There is no semester yet. Add its end-semester exam cycle under Setup → Exam Settings first.';
  else if ((start?.tests.length ?? 0) === 0) emptyText = 'There are no internal tests yet. Add them under Setup → Internal Test Settings first.';
  else if ((data?.papers.length ?? 0) === 0) emptyText = 'No subject has a date for this test yet. Set dates under Exam Preparation → Internal Test Timetable first.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="ta-cycle" label="Year · semester">
            <select id="ta-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => choose({ cycleId: Number(e.target.value) })}>
              {(start?.cycles ?? []).length === 0 && <option value="">No semesters yet</option>}
              {(start?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="ta-test" label="Test">
            <select id="ta-test" className={inputCls} value={testId ?? ''} onChange={(e) => choose({ testId: Number(e.target.value) })}>
              {(start?.tests ?? []).length === 0 && <option value="">No tests yet</option>}
              {(start?.tests ?? []).map((t) => <option key={t.id} value={t.id}>{t.code} · {t.name}</option>)}
            </select>
          </Field>
          <Field id="ta-date" label="Exam date">
            <select id="ta-date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)}>
              <option value="">All</option>
              {dates.map((d) => <option key={d} value={d}>{dmy(d)}</option>)}
            </select>
          </Field>
          <Field id="ta-session" label="Session">
            <select id="ta-session" className={inputCls} value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="">All</option>
              {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-label="Subjects" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Subjects</div>
            {papers.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full min-w-[480px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['QP code', 'Subject name', 'Date', 'Reg.', 'Pres.', 'Abs.'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {papers.map((p) => (
                      <tr key={p.subjectId} aria-selected={paper?.subjectId === p.subjectId} onClick={() => choosePaper(p.subjectId)} className={`cursor-pointer border-t border-line ${paper?.subjectId === p.subjectId ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                        <td className="px-2 py-1.5 font-mono text-xs">{p.qpCode || <span className="text-muted" title="This subject code has no QP code yet">–</span>}</td>
                        <td className="px-2 py-1.5">
                          {p.subjectName} <span className="font-mono text-xs">({p.subjectCode})</span>
                          <span className="block text-xs text-muted">{p.branch}</span>
                        </td>
                        <td className="px-2 py-1.5">{dmy(p.examDate)}{p.session ? ` ${sessionLabel(p.session)}` : ''}</td>
                        <td className="px-2 py-1.5 text-right">{p.registered}</td>
                        <td className="px-2 py-1.5 text-right">{p.taken ? p.present : '–'}</td>
                        <td className="px-2 py-1.5 text-right">{p.taken ? p.absent : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Attendance" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{paper ? `Attendance · ${paper.subjectCode}` : 'Attendance'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
              {canEdit && (
                <span className="flex gap-2 normal-case tracking-normal">
                  <button type="button" className={plain} disabled={!dirty || save.isPending} onClick={() => (setAbsent(null), setErrors([]))}>Cancel</button>
                  <button type="button" className={`${btn} ${primary}`} disabled={!dirty || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
                </span>
              )}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {!paper && <p className="text-muted">{emptyText}</p>}
              {paper && (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <label htmlFor="ta-hall" className="text-xs text-muted">Hall</label>
                    <select
                      id="ta-hall"
                      className="min-w-40 rounded border border-line bg-surface px-2 py-1 text-[13px] disabled:opacity-60"
                      value={hallFilter ?? ''}
                      disabled={!hasSeats}
                      onChange={(e) => setHallFilter(e.target.value === '' ? null : Number(e.target.value))}
                    >
                      <option value="">All halls</option>
                      {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </select>
                    <span className="text-xs text-muted">
                      {hasSeats
                        ? 'Mark the absentees hall by hall, as on the invigilator\'s sheet; saving always covers the whole subject.'
                        : studentsQuery.isFetching
                          ? 'Loading…'
                          : 'This subject has no seats in a saved seating plan yet. Save the plan under Seating Plans to mark attendance hall by hall.'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={plain} disabled={students.length === 0 || dirty} onClick={() => void print('REPORT')} title={dirty ? 'Save first to print' : undefined}>Print Attendance Report</button>
                    <button type="button" className={plain} disabled={students.length === 0 || dirty} onClick={() => void print('LABELS')}>Print Answer Booklet Cover Label</button>
                    <button type="button" className={plain} disabled={students.length === 0 || dirty || download.isPending} onClick={() => download.mutate()}>Export Attendance</button>
                  </div>

                  {errors.length > 0 && (
                    <div role="alert" className="mt-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                      <b>That could not be done.</b>
                      <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                    </div>
                  )}

                  <p className="mt-3 text-[13px]" role="status" aria-label="Abstract">
                    {hallFilter !== null && <b>{hallName}: </b>}Total registered: <b>{students.length}</b> · Present: <b>{students.length - absentees.length}</b> · Absent: <b>{absentees.length}</b>
                    {hallFilter !== null && <span className="text-muted"> (whole subject: {all.length} registered)</span>}
                    {!studentsQuery.data?.taken && students.length > 0 && !dirty && <span className="text-muted"> (attendance not taken yet; everyone shows as present)</span>}
                  </p>

                  {students.length === 0 ? (
                    <p className="mt-3 text-muted">{studentsQuery.isFetching ? 'Loading…' : 'No student of this subject\'s branch is in its semester.'}</p>
                  ) : (
                    <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                      <fieldset disabled={!canEdit} className="contents">
                        <table className="w-full border-collapse text-[13px]">
                          <thead>
                            <tr className="text-left text-xs">
                              {['S.No', 'Register No.', 'Name of the student', ...(hasSeats ? ['Hall', 'Seat'] : []), 'Present'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {students.map((s, i) => (
                              <tr key={s.studentId} className="border-t border-line">
                                <td className="px-2 py-1.5">{i + 1}</td>
                                <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo}</td>
                                <td className="px-2 py-1.5">{s.name}</td>
                                {hasSeats && <td className="px-2 py-1.5">{s.hallName}</td>}
                                {hasSeats && <td className="px-2 py-1.5">{s.seatNo ?? ''}</td>}
                                <td className="px-2 py-1.5"><input type="checkbox" aria-label={`Present: ${s.registerNo}`} checked={s.present} onChange={() => toggle(s.studentId)} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </fieldset>
                      <div>
                        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Absentees</h3>
                        {absentees.length === 0 ? (
                          <p className="text-[13px] text-muted">Nobody is absent.</p>
                        ) : (
                          <table className="w-full border-collapse text-[13px]">
                            <thead>
                              <tr className="text-left text-xs">
                                {['S.No', 'Register No.', 'Name'].map((h) => <th key={h} className="px-2 py-1 font-bold">{h}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {absentees.map((s, i) => (
                                <tr key={s.studentId} className="border-t border-line">
                                  <td className="px-2 py-1">{i + 1}</td>
                                  <td className="px-2 py-1 font-mono text-xs">{s.registerNo}</td>
                                  <td className="px-2 py-1">{s.name}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {printing && paper && (
        <div className="page-application hidden print:block">
          {printing.kind === 'LABELS' ? (
            <CoverLabels testName={test?.name ?? ''} paper={paper} students={students.filter((s) => s.present)} />
          ) : (
            printing.setup && <TestAttendanceReport setup={printing.setup} testName={test?.name ?? ''} paper={paper} students={students} hallName={hallName} />
          )}
        </div>
      )}
    </>
  );
}
