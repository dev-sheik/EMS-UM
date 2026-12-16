import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  externalText,
  markText,
  parseExternalText,
  parseMarkText,
  type CycleOption,
  type ResultKind,
  type ResultsScreen,
  type StudentResults,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const RESULT_LABEL: Record<ResultKind, string> = { PASS: 'Pass', REAPPEAR: 'Re-appear', ABSENT: 'Absent', WITHHELD: 'Withheld', PENDING: 'Pending' };
const RESULT_CLASS: Record<ResultKind, string> = { PASS: 'text-ok', REAPPEAR: 'text-bad', ABSENT: 'text-bad', WITHHELD: 'text-warn', PENDING: 'text-muted' };

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';
const num = (n: number | null) => (n === null ? '–' : String(n));

/**
 * Individual Mark Entry: one student's registered subjects with internal and end semester marks, total, grade, grade point
 * and result for an exam cycle. Internal marks are typed as a number, AB or AS; end semester marks as a number, AB or WH.
 * Totals, grades and results are worked out by the server whenever the marks are saved.
 */
export default function IndividualMarkEntryPage() {
  const { can } = useAccess();
  const canEdit = can('individual-mark-entry', 'FULL');

  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [asked, setAsked] = useState<{ cycleId: number; q: string } | null>(null);
  const [data, setData] = useState<StudentResults | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const screen = useQuery({ queryKey: ['results', 'screen'], queryFn: async () => (await api.get<ResultsScreen>('/individual-marks/screen')).data });
  const cycles = screen.data?.cycles ?? [];
  const cycleId = cycleChoice ?? cycles.find((c) => c.isCurrent)?.id ?? cycles[0]?.id ?? null;
  const decimals = data?.decimals ?? 0;

  const find = useMutation({
    mutationFn: async (q: { cycleId: number; q: string }) => (await api.get<StudentResults>('/individual-marks', { params: q })).data,
    onSuccess: (result) => {
      setData(result);
      setEdits({});
      setErrors([]);
      setSaved(false);
    },
    onError: (error) => {
      setData(null);
      setErrors(errorLines(error));
    },
  });
  const get = async (event: FormEvent) => {
    event.preventDefault();
    if (cycleId === null || query.trim() === '') return;
    if (Object.keys(edits).length > 0 && !(await askConfirm('Discard your unsaved changes?'))) return;
    const q = { cycleId, q: query.trim() };
    setAsked(q);
    find.mutate(q);
  };

  /** Typed cells that parse and differ from what is saved, and the ones that do not parse. */
  const { internal, external, attendance, invalid } = useMemo(() => {
    const i: { subjectId: number; status: string; mark: number | null }[] = [];
    const e: { subjectId: number; status: string; mark: number | null }[] = [];
    const a: { subjectId: number; present: boolean }[] = [];
    const bad = new Set<string>();
    for (const [k, text] of Object.entries(edits)) {
      const [kind, id] = k.split(':') as ['i' | 'e' | 'a', string];
      const subjectId = Number(id);
      const row = data?.rows.find((r) => r.subjectId === subjectId);
      if (!row) continue;
      if (kind === 'a') {
        if ((text === 'PRESENT' || text === 'ABSENT') && text !== row.attendance) a.push({ subjectId, present: text === 'PRESENT' });
      } else if (kind === 'i') {
        const parsed = parseMarkText(text, decimals);
        if ('error' in parsed) bad.add(k);
        else if (markText(row.internal) !== markText(parsed.cell)) i.push({ subjectId, ...parsed.cell });
      } else {
        const parsed = parseExternalText(text, decimals);
        if ('error' in parsed) bad.add(k);
        else if (externalText(row.external) !== externalText(parsed.cell)) e.push({ subjectId, ...parsed.cell });
      }
    }
    return { internal: i, external: e, attendance: a, invalid: bad };
  }, [edits, data, decimals]);
  const dirty = Object.keys(edits).length > 0;

  const save = useMutation({
    mutationFn: async () => (await api.put<StudentResults>('/individual-marks', { cycleId: data?.cycleId, studentId: data?.student.studentId, internal, external, attendance })).data,
    onSuccess: (result) => {
      setData(result);
      setEdits({});
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  const edit = (key: string, text: string) => {
    setSaved(false);
    setEdits((e) => ({ ...e, [key]: text }));
  };
  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const th = 'border border-line px-1.5 py-1 text-center font-bold';
  const td = 'border border-line px-1.5 py-1';

  return (
    <section aria-label="Individual mark entry" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Individual mark entry</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        {canEdit && data && (
          <span className="flex gap-2 normal-case tracking-normal">
            <button type="button" className={plain} disabled={!dirty || save.isPending} onClick={() => (setEdits({}), setErrors([]))}>Cancel</button>
            <button type="button" className={`${btn} ${primary}`} disabled={(internal.length + external.length + attendance.length === 0) || invalid.size > 0 || save.isPending || data.published} onClick={() => save.mutate()}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </span>
        )}
      </div>

      <div className="min-h-0 overflow-y-auto pb-2">
        <form onSubmit={get} className="flex flex-wrap items-end gap-x-5 gap-y-3 border-b border-line px-3.5 py-3">
          <div className="w-72">
            <label htmlFor="ie-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
            <select id="ie-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setData(null), setEdits({}), setErrors([]))}>
              {cycles.length === 0 && <option value="">No exam cycles yet</option>}
              {cycles.map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </div>
          <div className="w-64">
            <label htmlFor="ie-q" className="mb-0.5 block text-xs text-muted">Register number / roll number</label>
            <input id="ie-q" className={inputCls} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <button type="submit" className={`${btn} ${primary}`} disabled={cycleId === null || query.trim() === '' || find.isPending}>{find.isPending ? 'Loading…' : 'GET'}</button>
          </div>
          {data && (
            <div aria-label="Student" className="flex min-w-72 flex-1 flex-wrap items-center gap-x-6 gap-y-1.5 rounded border border-line bg-surface-2 px-4 py-1.5">
              <div className="min-w-0 pr-1">
                <div className="truncate text-[15px] font-semibold leading-tight text-fg">{data.student.name}</div>
                <div className="font-mono text-xs leading-tight text-muted">{data.student.registerNo}</div>
              </div>
              {(
                [
                  ['Programme', data.student.branch],
                  ['Batch', String(data.student.batchYear)],
                  ['Semester', String(data.student.semesterNo)],
                  ['Roll no.', data.student.rollNo],
                ] as const
              )
                .filter(([, value]) => value !== '')
                .map(([label, value]) => (
                  <div key={label} className="border-l border-line pl-6">
                    <div className="text-[11px] leading-tight text-muted">{label}</div>
                    <div className="text-[13px] font-medium leading-tight text-fg">{value}</div>
                  </div>
                ))}
            </div>
          )}
        </form>

        {errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}

        {!data ? (
          <p className="p-4 text-muted">{screen.isLoading ? 'Loading…' : asked ? '' : 'Enter a register number or roll number and choose GET.'}</p>
        ) : (
          <>
            {data.published && (
              <p role="alert" className="mx-3.5 mb-2 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
                The results of this exam cycle are published, so marks cannot be changed. Unpublish them under Setup → Result Publication first.
              </p>
            )}
            <div className="flex flex-wrap gap-x-8 gap-y-0.5 px-3.5 pb-2.5 pt-2.5 text-xs text-muted">
              <p>CIA: a number, AB or AS. ESE: a number, AB or WH.</p>
              <p>Total, grade and result are recalculated on save.</p>
              <p>Status is the paper's attendance; papers with the same question paper code share it.</p>
            </div>
            <fieldset disabled={!canEdit || data.published} className="contents">
              <div className="overflow-x-auto px-3.5 pb-3">
                <table className="w-full min-w-[1100px] border-collapse text-[12.5px]">
                  <thead>
                    <tr>
                      {['Sem', 'Code', 'Name', 'Status', 'Cr.', 'CIA Max', 'CIA Min', 'ESE Max', 'ESE Min', 'TOT Max', 'TOT Min', 'CIA Mark', 'ESE Mark', 'Mod.', 'TOT Mark', 'Grade', 'GP', 'Result'].map((h) => <th key={h} className={th}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => {
                      const ik = `i:${r.subjectId}`;
                      const ek = `e:${r.subjectId}`;
                      const ak = `a:${r.subjectId}`;
                      return (
                        <tr key={r.subjectId} className={r.moderation > 0 ? 'bg-warn-bg/40' : ''}>
                          <td className={`${td} text-center`}>{r.semesterNo}</td>
                          <td className={`${td} font-mono`}>{r.code}</td>
                          <td className={td}>{r.name}</td>
                          <td className="border border-line p-0.5 text-center">
                            <select aria-label={`Status of ${r.code}`} disabled={r.qpCode === ''} title={r.qpCode === '' ? 'No question paper code in the exam timetable' : `Attendance of paper ${r.qpCode}`}
                              value={edits[ak] ?? r.attendance} onChange={(e) => edit(ak, e.target.value)}
                              className={`w-[5.5rem] rounded border border-transparent bg-surface px-0.5 py-0.5 disabled:opacity-60 ${ak in edits ? 'font-semibold' : ''} ${(edits[ak] ?? r.attendance) === 'ABSENT' ? 'text-bad' : ''}`}>
                              <option value="PRESENT">Present</option>
                              <option value="ABSENT">Absent</option>
                            </select>
                          </td>
                          <td className={`${td} text-center`}>{num(r.credits)}</td>
                          <td className={`${td} text-center`}>{num(r.internalMax)}</td>
                          <td className={`${td} text-center`}>{num(r.internalMin)}</td>
                          <td className={`${td} text-center`}>{num(r.externalMax)}</td>
                          <td className={`${td} text-center`}>{num(r.externalMin)}</td>
                          <td className={`${td} text-center`}>{num(r.totalMax)}</td>
                          <td className={`${td} text-center`}>{num(r.totalMin)}</td>
                          <td className="border border-line p-0.5">
                            <input aria-label={`CIA mark of ${r.code}`} aria-invalid={invalid.has(ik)} maxLength={8} value={edits[ik] ?? markText(r.internal)} onChange={(e) => edit(ik, e.target.value)}
                              className={`w-16 rounded border px-1 py-0.5 text-center ${invalid.has(ik) ? 'border-bad bg-bad-bg' : 'border-transparent bg-surface'} ${ik in edits ? 'font-semibold' : ''}`} />
                          </td>
                          <td className="border border-line p-0.5">
                            <input aria-label={`ESE mark of ${r.code}`} aria-invalid={invalid.has(ek)} maxLength={8} value={edits[ek] ?? externalText(r.external)} onChange={(e) => edit(ek, e.target.value)}
                              className={`w-16 rounded border px-1 py-0.5 text-center ${invalid.has(ek) ? 'border-bad bg-bad-bg' : 'border-transparent bg-surface'} ${ek in edits ? 'font-semibold' : ''}`} />
                          </td>
                          <td className={`${td} text-center`}>{r.moderation > 0 ? `+${r.moderation}` : ''}</td>
                          <td className={`${td} text-center font-semibold`}>{num(r.total)}</td>
                          <td className={`${td} text-center`}>{r.grade}</td>
                          <td className={`${td} text-center`}>{num(r.gradePoint)}</td>
                          <td className={`${td} text-center font-semibold ${RESULT_CLASS[r.result]}`}>{RESULT_LABEL[r.result]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </fieldset>
            {data.rows.length === 0 && <p className="px-3.5 text-muted">This student has no registered subjects in this cycle.</p>}
          </>
        )}
      </div>
    </section>
  );
}
