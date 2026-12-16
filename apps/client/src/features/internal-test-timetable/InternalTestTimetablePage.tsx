import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  workingDays,
  type CycleOption,
  type ExamSession,
  type TestPaper,
  type TestTimetableData,
  type TestTimetableScreen,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines, splitErrors } from '../../lib/errors';
import { FieldError } from '../../components/FieldError';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
/** Internal tests run within a semester: the year and semester, not the end-semester or supplementary exam. */
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]}${c.isCurrent ? ' (current)' : ''}`;
const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const cellCls = 'rounded border border-line bg-surface px-1.5 py-1 text-xs';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

type Edit = { examDate?: string; session?: ExamSession | null };
type Query = { cycleId: number | null; testId: number | null; batchYear: number | null };

/**
 * Internal Test Timetable: a grid of the programme category's branches against paper numbers; each paper has a date and a
 * session. Papers are the branch's subjects of the batch's current semester.
 */
export default function InternalTestTimetablePage() {
  const { can } = useAccess();
  const canEdit = can('internal-test-timetable', 'FULL');
  const queryClient = useQueryClient();

  const [choice, setChoice] = useState<{ cycleId?: number; testId?: number; batchYear?: number }>({});
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [startDate, setStartDate] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown in the cell of the paper they belong to, by subject id. */
  const [paperErrors, setPaperErrors] = useState<Record<number, string>>({});
  const [saved, setSaved] = useState(false);

  const screen = useQuery({ queryKey: ['test-timetable', 'screen'], queryFn: async () => (await api.get<TestTimetableScreen>('/internal-test-timetable/screen')).data });
  const start = screen.data;
  const query: Query = {
    cycleId: choice.cycleId ?? start?.cycleId ?? null,
    testId: choice.testId ?? start?.testId ?? null,
    batchYear: choice.batchYear ?? start?.batchYear ?? null,
  };
  const isStart = start !== undefined && query.cycleId === start.cycleId && query.testId === start.testId && query.batchYear === start.batchYear;
  const key = ['test-timetable', 'data', query.cycleId, query.testId, query.batchYear];
  const loaded = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<TestTimetableData>('/internal-test-timetable', { params: query })).data,
    enabled: start !== undefined && !isStart && query.cycleId !== null && query.testId !== null && query.batchYear !== null,
  });
  const data: TestTimetableData | undefined = isStart ? start : loaded.data;

  const holidays = useMemo(() => new Map((data?.holidays ?? []).map((h) => [h.date, h])), [data]);
  const rows = useMemo(
    () => (data?.rows ?? []).map((r) => ({ ...r, papers: r.papers.map((p): TestPaper => ({ ...p, ...edits[p.subjectId] } as TestPaper)) })),
    [data, edits],
  );
  const columns = Math.max(0, ...rows.map((r) => r.papers.length));
  const dirty = Object.keys(edits).length > 0;
  const hasDates = rows.some((r) => r.papers.some((p) => p.examDate !== '' || p.session !== null));
  const test = start?.tests.find((t) => t.id === query.testId);
  const cycle = start?.cycles.find((c) => c.id === query.cycleId);

  const choose = async (next: typeof choice) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setChoice({ ...choice, ...next });
    setEdits({});
    setErrors([]);
    setPaperErrors({});
    setSaved(false);
  };
  const edit = (subjectId: number, patch: Edit) => {
    setSaved(false);
    setPaperErrors(({ [subjectId]: _gone, ...rest }) => rest);
    setEdits((e) => ({ ...e, [subjectId]: { ...e[subjectId], ...patch } }));
  };

  const store = (result: TestTimetableData) => {
    if (isStart) queryClient.setQueryData(['test-timetable', 'screen'], (old: TestTimetableScreen | undefined) => (old ? { ...old, ...result } : old));
    else queryClient.setQueryData(key, result);
    setEdits({});
    setErrors([]);
    setPaperErrors({});
  };
  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put<TestTimetableData>(
          '/internal-test-timetable',
          {
            cycleId: query.cycleId,
            testId: query.testId,
            entries: rows.flatMap((r) => r.papers).filter((p) => edits[p.subjectId] !== undefined).map((p) => ({ subjectId: p.subjectId, examDate: p.examDate, session: p.session })),
          },
          { params: { batchYear: query.batchYear } },
        )
      ).data,
    onSuccess: (result) => {
      store(result);
      setSaved(true);
    },
    onError: (error) => {
      // The server names a paper as "entries.<position>", in the order the papers were sent.
      const sent = rows.flatMap((r) => r.papers).filter((p) => edits[p.subjectId] !== undefined);
      const split = splitErrors(error, sent.map((_, i) => `entries.${i}`));
      setPaperErrors(Object.fromEntries(Object.entries(split.fields).flatMap(([key, message]) => {
        const paper = sent[Number(key.split('.')[1])];
        return paper ? [[paper.subjectId, message]] : [];
      })));
      setErrors(split.general);
    },
  });
  const clear = useMutation({
    mutationFn: async () => (await api.delete<TestTimetableData>('/internal-test-timetable', { params: query })).data,
    onSuccess: (result) => {
      store(result);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/internal-test-timetable/export', { params: query, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'internal-test-timetable.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the timetable.']),
  });

  /** Gives paper number n the n-th working day from the start date (the same for every branch), forenoon unless already set. */
  const fill = async () => {
    if (startDate === '') return;
    if (hasDates && !(await askConfirm('Replace the dates already set for these papers?'))) return;
    const days = workingDays(startDate, columns, new Set((data?.holidays ?? []).filter((h) => h.isFullDay).map((h) => h.date)));
    setSaved(false);
    setEdits((current) => {
      const next = { ...current };
      for (const r of rows) {
        r.papers.forEach((p, i) => {
          next[p.subjectId] = { ...next[p.subjectId], examDate: days[i] ?? '', session: p.session ?? 'FORENOON' };
        });
      }
      return next;
    });
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  let emptyText = 'There are no branches or papers for these choices.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((start?.cycles.length ?? 0) === 0) emptyText = 'There is no semester yet. Add its end-semester exam cycle under Setup → Exam Settings first.';
  else if ((start?.tests.length ?? 0) === 0) emptyText = 'There are no internal tests yet. Add them under Setup → Internal Test Settings first.';
  else if (rows.every((r) => r.papers.length === 0)) emptyText = `No subjects are set up for semester ${data?.semesterNo ?? ''} of ${cycle?.year ?? ''} for this batch.`;

  return (
    <section aria-label="Internal test timetable" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg print:hidden">
        <span>Internal test timetable</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        <span className="flex gap-2 normal-case tracking-normal">
          <button type="button" className={plain} disabled={dirty || download.isPending || !hasDates} onClick={() => download.mutate()} title={dirty ? 'Save first to export' : 'Download as an Excel file'}>
            Export
          </button>
          <button type="button" className={plain} disabled={!hasDates} onClick={() => window.print()}>Print</button>
          {canEdit && (
            <>
              <button
                type="button"
                className={plain}
                disabled={dirty || clear.isPending || !hasDates}
                onClick={() => void askConfirm('Clear every date and session shown?', { danger: true }).then((ok) => ok && clear.mutate())}
              >
                Clear Ex.Date
              </button>
              <button type="button" className={plain} disabled={!dirty || save.isPending} onClick={() => (setEdits({}), setErrors([]), setPaperErrors({}))}>Cancel</button>
              <button type="button" className={`${btn} ${primary}`} disabled={!dirty || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
            </>
          )}
        </span>
      </div>

      <div className="min-h-0 overflow-y-auto pb-2">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] items-end gap-x-5 gap-y-3 border-b border-line px-3.5 py-3 print:hidden">
          <div>
            <label htmlFor="it-cycle" className="mb-0.5 block text-xs text-muted">Year · semester</label>
            <select id="it-cycle" className={inputCls} value={query.cycleId ?? ''} onChange={(e) => choose({ cycleId: Number(e.target.value) })}>
              {(start?.cycles ?? []).length === 0 && <option value="">No semesters yet</option>}
              {(start?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="it-test" className="mb-0.5 block text-xs text-muted">Test</label>
            <select id="it-test" className={inputCls} value={query.testId ?? ''} onChange={(e) => choose({ testId: Number(e.target.value) })}>
              {(start?.tests ?? []).length === 0 && <option value="">No tests yet</option>}
              {(start?.tests ?? []).map((t) => (
                <option key={t.id} value={t.id}>{start?.levels.find((l) => l.id === t.levelId)?.name} · {t.code} · {t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="it-batch" className="mb-0.5 block text-xs text-muted">Batch</label>
            <select id="it-batch" className={inputCls} value={query.batchYear ?? ''} onChange={(e) => choose({ batchYear: Number(e.target.value) })}>
              {(start?.batches ?? []).length === 0 && <option value="">No students yet</option>}
              {(start?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          {canEdit && (
            <div>
              <label htmlFor="it-start" className="mb-0.5 block text-xs text-muted">Start date</label>
              <div className="flex gap-2">
                <input id="it-start" type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                <button type="button" className={plain} disabled={startDate === '' || columns === 0} onClick={fill}>Fill dates</button>
              </div>
            </div>
          )}
        </div>

        <h2 className="hidden px-3.5 py-2 text-base font-bold print:block">
          {test?.name} timetable · {cycle?.name} · batch {query.batchYear} · semester {data?.semesterNo}
        </h2>

        {errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}

        {columns === 0 ? (
          <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
        ) : (
          <>
            <p className="px-3.5 pt-3 text-[12.5px] text-muted print:hidden">
              Semester {data?.semesterNo} papers of batch {query.batchYear}. Days that are Sundays or holidays are flagged.
            </p>
            <fieldset disabled={!canEdit} className="contents">
              <div className="overflow-x-auto px-3.5 py-3">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      <th className="border border-line px-2 py-1.5 font-bold">Programme / branch</th>
                      {Array.from({ length: columns }, (_, i) => <th key={i} className="border border-line px-2 py-1.5 font-bold">Paper #{i + 1}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.branchId} className="align-top">
                        <th scope="row" className="border border-line px-2 py-1.5 text-left font-semibold">{r.branch}</th>
                        {Array.from({ length: columns }, (_, i) => {
                          const p = r.papers[i];
                          if (!p) return <td key={i} className="border border-line" />;
                          const holiday = p.examDate !== '' && (holidays.get(p.examDate)?.nature ?? (isSunday(p.examDate) ? 'Sunday' : ''));
                          return (
                            <td key={i} className="border border-line px-2 py-1.5">
                              <div className="font-mono text-xs">{p.code}</div>
                              <div className="mb-1 text-xs">{p.name}</div>
                              <div className="flex gap-1 print:hidden">
                                <input type="date" aria-label={`Date of ${p.code} for ${r.branch}`} className={cellCls} value={p.examDate} onChange={(e) => edit(p.subjectId, { examDate: e.target.value })} />
                                <select aria-label={`Session of ${p.code} for ${r.branch}`} className={cellCls} value={p.session ?? ''} onChange={(e) => edit(p.subjectId, { session: (e.target.value || null) as ExamSession | null })}>
                                  <option value="">—</option>
                                  {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                              </div>
                              <div className="hidden text-xs print:block">
                                {p.examDate.split('-').reverse().join('-')} {EXAM_SESSIONS.find((s) => s.value === p.session)?.label}
                              </div>
                              {holiday && <div className="text-xs text-warn print:hidden">Holiday: {holiday}</div>}
                              <FieldError message={paperErrors[p.subjectId]} />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
          </>
        )}
      </div>
    </section>
  );
}
