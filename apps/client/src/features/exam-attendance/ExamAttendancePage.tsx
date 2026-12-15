import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  sessionLabel,
  type AttendanceData,
  type AttendanceScreen,
  type AttendanceStudents,
  type CycleOption,
  type DummySetup,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { AttendanceReport, BarcodeLabels } from './AttendancePrint';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

type PrintKind = 'REPORT' | 'ABSENTEES' | 'LABELS';

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * End Semester Attendance: who was present at each paper. Everyone starts as present and the absentees are unticked, as
 * on the hall attendance sheet. Absentees are left out of dummy numbering once the sheet is saved.
 */
export default function ExamAttendancePage() {
  const { can } = useAccess();
  const canEdit = can('end-semester-attendance', 'FULL');
  const queryClient = useQueryClient();

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [session, setSession] = useState('');
  const [qpCode, setQpCode] = useState<string | null>(null);
  const [absent, setAbsent] = useState<Set<number> | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [printing, setPrinting] = useState<{ kind: PrintKind; setup: DummySetup | null } | null>(null);
  const [hallFilter, setHallFilter] = useState<number | null>(null);

  const screen = useQuery({ queryKey: ['attendance', 'screen'], queryFn: async () => (await api.get<AttendanceScreen>('/exam-attendance/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['attendance', 'data', cycleId],
    queryFn: async () => (await api.get<AttendanceData>('/exam-attendance', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: AttendanceData | undefined = cycleId === startCycle ? screen.data : loaded.data;

  const papers = useMemo(() => (data?.papers ?? []).filter((p) => (date === '' || p.examDate === date) && (session === '' || p.session === session)), [data, date, session]);
  const paper = papers.find((p) => p.qpCode === qpCode) ?? papers[0] ?? null;

  const studentsQuery = useQuery({
    queryKey: ['attendance', 'students', cycleId, paper?.qpCode],
    queryFn: async () => (await api.get<AttendanceStudents>('/exam-attendance/students', { params: { cycleId, qpCode: paper?.qpCode } })).data,
    enabled: paper !== null && cycleId !== null,
  });
  const saved0 = useMemo(() => new Set((studentsQuery.data?.students ?? []).filter((s) => !s.present).map((s) => s.studentId)), [studentsQuery.data]);
  const absentNow = absent ?? saved0;
  // The whole paper is what is saved; a hall filter only narrows what is shown, counted and printed.
  const all = useMemo(() => (studentsQuery.data?.students ?? []).map((s) => ({ ...s, present: !absentNow.has(s.studentId) })), [studentsQuery.data, absentNow]);
  // Only the halls where this paper's students are seated, not every hall of the session's plan.
  const halls = (studentsQuery.data?.halls ?? []).filter((h) => all.some((s) => s.hallId === h.id));
  const hallName = halls.find((h) => h.id === hallFilter)?.name ?? '';
  const students = hallFilter === null ? all : all.filter((s) => s.hallId === hallFilter);
  const absentees = students.filter((s) => !s.present);
  const hasSeats = halls.length > 0;
  const dirty = absent !== null;
  // Attendance not taken yet: everyone shows as present, and that can be saved as it is.
  const canSave = dirty || (studentsQuery.data?.taken === false && (studentsQuery.data?.students.length ?? 0) > 0);

  const choosePaper = (code: string) => {
    setQpCode(code);
    setHallFilter(null);
    setAbsent(null);
    setErrors([]);
    setSaved(false);
    // On a long list the attendance panel may be out of view; bring it up.
    document.getElementById('attendance-panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
    mutationFn: async () => (await api.put<AttendanceData>('/exam-attendance', { cycleId, qpCode: paper?.qpCode, entries: all.map((s) => ({ studentId: s.studentId, present: s.present })) })).data,
    onSuccess: (result) => {
      queryClient.setQueryData(['attendance', 'data', result.cycleId], result);
      if (result.cycleId === startCycle) queryClient.setQueryData(['attendance', 'screen'], (old: AttendanceScreen | undefined) => (old ? { ...old, ...result } : old));
      void queryClient.invalidateQueries({ queryKey: ['attendance', 'students', result.cycleId] });
      void queryClient.invalidateQueries({ queryKey: ['dummy'] });
      setAbsent(null);
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async (kind: 'absentees' | 'labels') =>
      (await api.get<Blob>('/exam-attendance/export', { params: { cycleId, qpCode: paper?.qpCode, kind, ...(hallFilter !== null && { hallId: hallFilter }) }, responseType: 'blob' })).data,
    onSuccess: (blob, kind) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = kind === 'labels' ? 'bc-labels.xlsx' : 'absentees.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the file.']),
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
  const print = async (kind: PrintKind) => {
    try {
      const setup = kind === 'LABELS' ? null : (await api.get<DummySetup>('/exam-attendance/setup', { params: { cycleId } })).data;
      setPrinting({ kind, setup });
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const dates = [...new Set((data?.papers ?? []).map((p) => p.examDate).filter(Boolean))].sort();
  let emptyText = 'No question papers match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if ((data?.papers.length ?? 0) === 0) emptyText = 'No question paper codes are assigned for this cycle yet. Assign them under Exam Preparation → Question Paper Code Assignment first.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="at-cycle" label="Exam cycle">
            <select id="at-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setQpCode(null), setAbsent(null))}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="at-date" label="Exam date">
            <select id="at-date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)}>
              <option value="">All</option>
              {dates.map((d) => <option key={d} value={d}>{dmy(d)}</option>)}
            </select>
          </Field>
          <Field id="at-session" label="Session">
            <select id="at-session" className={inputCls} value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="">All</option>
              {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-label="Papers" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Question papers</div>
            {papers.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 max-h-[calc(100vh-16rem)] overflow-auto">
                <table className="w-full min-w-[480px] border-collapse text-[13px]">
                  <thead className="sticky top-0 z-10 bg-surface">
                    <tr className="text-left text-xs">
                      {['Q.P. code', 'Subject name', 'Date', 'Reg.', 'Pres.', 'Abs.'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {papers.map((p) => (
                      <tr key={p.qpCode} aria-selected={paper?.qpCode === p.qpCode} onClick={() => choosePaper(p.qpCode)} className={`cursor-pointer border-t border-line ${paper?.qpCode === p.qpCode ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                        <td className="px-2 py-1.5 font-mono text-xs">{p.qpCode}</td>
                        <td className="px-2 py-1.5">{p.subjectName}{p.alsoFor.length > 0 && <span className="text-muted"> (+{p.alsoFor.length})</span>}</td>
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

          <section id="attendance-panel" aria-label="Attendance" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{paper ? `Attendance · ${paper.qpCode}` : 'Attendance'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
              {canEdit && (
                <span className="flex gap-2 normal-case tracking-normal">
                  <button type="button" className={plain} disabled={!dirty || save.isPending} onClick={() => (setAbsent(null), setErrors([]))}>Cancel</button>
                  <button type="button" className={`${btn} ${primary}`} disabled={!canSave || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
                </span>
              )}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {!paper && <p className="text-muted">{emptyText}</p>}
              {paper && (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
                    <label htmlFor="at-hall" className="text-xs text-muted">Hall</label>
                    <select
                      id="at-hall"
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
                        ? 'Mark the absentees hall by hall, as on the invigilator\'s sheet; saving always covers the whole paper.'
                        : studentsQuery.isFetching
                          ? 'Loading…'
                          : 'This paper has no seats in a saved seating plan yet. Save the plan under Seating Plans to mark attendance hall by hall.'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 print:hidden">
                    <button type="button" className={plain} disabled={students.length === 0 || dirty} onClick={() => void print('REPORT')} title={dirty ? 'Save first to print' : undefined}>Print Attendance Report</button>
                    <button type="button" className={plain} disabled={absentees.length === 0 || dirty} onClick={() => void print('ABSENTEES')}>Print Absentees</button>
                    <button type="button" className={plain} disabled={absentees.length === 0 || dirty || download.isPending} onClick={() => download.mutate('absentees')}>Export Absentees</button>
                    <button type="button" className={plain} disabled={students.length === 0 || dirty} onClick={() => void print('LABELS')}>Print BC Label</button>
                    <button type="button" className={plain} disabled={students.length === 0 || dirty || download.isPending} onClick={() => download.mutate('labels')}>Export BC Label</button>
                  </div>

                  {errors.length > 0 && (
                    <div role="alert" className="mt-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                      <b>That could not be done.</b>
                      <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                    </div>
                  )}

                  <p className="mt-3 text-[13px]" role="status" aria-label="Abstract">
                    {hallFilter !== null && <b>{hallName}: </b>}Total registered: <b>{students.length}</b> · Present: <b>{students.length - absentees.length}</b> · Absent: <b>{absentees.length}</b>
                    {hallFilter !== null && <span className="text-muted"> (whole paper: {all.length} registered)</span>}
                    {!studentsQuery.data?.taken && students.length > 0 && !dirty && <span className="text-muted"> (attendance not taken yet; everyone shows as present)</span>}
                  </p>

                  {students.length === 0 ? (
                    <p className="mt-3 text-muted">{studentsQuery.isFetching ? 'Loading…' : 'Nobody is registered for this paper on the saved nominal roll.'}</p>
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
                                <td className="px-2 py-1.5">
                                  <input type="checkbox" aria-label={`Present: ${s.registerNo}`} checked={s.present} onChange={() => toggle(s.studentId)} />
                                </td>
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
            <BarcodeLabels paper={paper} students={students.filter((s) => s.present)} />
          ) : (
            printing.setup && <AttendanceReport setup={printing.setup} paper={paper} students={students} absenteesOnly={printing.kind === 'ABSENTEES'} hallName={hallName} />
          )}
        </div>
      )}
    </>
  );
}
