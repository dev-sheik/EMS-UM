import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnalysisLine, CycleOption, ModerationData, ModerationFilter, ModerationScreen } from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';
const num = (n: number | null) => (n === null ? '–' : String(n));
const params = (f: ModerationFilter) => ({
  ...(f.cycleId !== null && { cycleId: f.cycleId }),
  ...(f.batchYear !== null && { batchYear: f.batchYear }),
  ...(f.levelId !== null && { levelId: f.levelId }),
  ...(f.semesterNo !== null && { semesterNo: f.semesterNo }),
  maxPerSemester: f.maxPerSemester,
  ...(f.maxPerSubject !== null && { maxPerSubject: f.maxPerSubject }),
});

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

function Analysis({ title, lines, labelHead }: Readonly<{ title: string; lines: AnalysisLine[]; labelHead: string }>) {
  // The panel scrolls as one; the header stays put at its top while the rows pass under it.
  const th = 'sticky top-0 z-10 border-b border-line bg-surface px-2 py-1 font-bold';
  return (
    <div className="flex min-h-0 flex-col">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      {lines.length === 0 ? (
        <p className="text-[13px] text-muted">Nothing to show.</p>
      ) : (
        <div className="min-h-0 overflow-auto print:overflow-visible">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="text-left text-xs">
              <th className={th}>S.No</th>
              <th className={th}>{labelHead}</th>
              {["Reg'd", 'Passed BM', 'Pass %', 'Passed AM', 'Total AM', 'Pass %'].map((h, i) => <th key={`${h}-${i}`} className={`${th} text-right`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.key} className="border-t border-line">
                <td className="px-2 py-1">{i + 1}</td>
                <td className="px-2 py-1">{l.label}</td>
                <td className="px-2 py-1 text-right">{l.registered}</td>
                <td className="px-2 py-1 text-right">{l.passedBefore}</td>
                <td className="px-2 py-1 text-right">{l.passPercentBefore}</td>
                <td className="px-2 py-1 text-right">{l.passedAfter}</td>
                <td className="px-2 py-1 text-right">{l.totalAfter}</td>
                <td className="px-2 py-1 text-right">{l.passPercentAfter}</td>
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
 * Moderation: a student who fails exactly one subject of the semester by no more than the allowed marks can be given the
 * marks needed to pass. Run shows who is eligible and the analysis; Update applies the ticked rows; Reverse takes the
 * latest update back. BM is before moderation and AM is after it.
 */
export default function ModerationPage() {
  const { can } = useAccess();
  const canEdit = can('moderation', 'FULL');
  const queryClient = useQueryClient();

  const [choice, setChoice] = useState<Partial<ModerationFilter>>({});
  const [ran, setRan] = useState<ModerationData | null>(null);
  const [untick, setUntick] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const screen = useQuery({ queryKey: ['moderation', 'screen'], queryFn: async () => (await api.get<ModerationScreen>('/moderation/screen')).data });
  const start = screen.data;
  const filter: ModerationFilter = {
    cycleId: choice.cycleId ?? start?.filter.cycleId ?? null,
    batchYear: choice.batchYear ?? start?.filter.batchYear ?? null,
    levelId: choice.levelId ?? start?.filter.levelId ?? null,
    semesterNo: choice.semesterNo ?? start?.filter.semesterNo ?? null,
    maxPerSemester: choice.maxPerSemester ?? start?.filter.maxPerSemester ?? 5,
    maxPerSubject: choice.maxPerSubject === undefined ? (start?.filter.maxPerSubject ?? null) : choice.maxPerSubject,
  };
  // What is on screen: the result of the last Run, or the first view's own result while nothing was changed.
  const data: ModerationData | null = ran ?? (start && JSON.stringify(filter) === JSON.stringify(start.filter) ? start : null);
  const stale = ran === null && data === null;
  const ready = filter.cycleId !== null && filter.batchYear !== null && filter.levelId !== null && filter.semesterNo !== null;

  const set = (next: Partial<ModerationFilter>) => {
    setChoice({ ...choice, ...next });
    setRan(null);
    setUntick(new Set());
    setErrors([]);
    setNote('');
  };
  const take = (result: ModerationData, message = '') => {
    setRan(result);
    setUntick(new Set());
    setErrors([]);
    setNote(message);
    void queryClient.invalidateQueries({ queryKey: ['marks'] });
  };

  const run = useMutation({
    mutationFn: async () => (await api.get<ModerationData>('/moderation', { params: params(filter) })).data,
    onSuccess: (result) => take(result),
    onError: (error) => setErrors(errorLines(error)),
  });
  const selected = useMemo(() => (data?.rows ?? []).filter((r) => !untick.has(r.key)).map((r) => r.key), [data, untick]);
  const update = useMutation({
    mutationFn: async () => (await api.post<ModerationData>('/moderation/update', { ...filter, selected })).data,
    onSuccess: (result) => take(result, 'Moderation marks were added to the selected rows.'),
    onError: (error) => setErrors(errorLines(error)),
  });
  const reverse = useMutation({
    mutationFn: async () => (await api.post<ModerationData>('/moderation/reverse', filter)).data,
    onSuccess: (result) => take(result, 'The latest moderation was reversed.'),
    onError: (error) => setErrors(errorLines(error)),
  });

  const toggle = (key: string) =>
    setUntick((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const applied = data?.lastRun?.status === 'APPLIED';
  const busy = run.isPending || update.isPending || reverse.isPending;
  const th = 'border border-line px-1.5 py-1 text-center font-bold';
  const td = 'border border-line px-1.5 py-1';

  return (
    <section aria-label="Moderation" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg print:hidden">
        <span>Moderation marks eligibility</span>
        <span className="flex-1" />
        {applied && <StatusBadge>APPLIED</StatusBadge>}
        <span className="flex gap-2 normal-case tracking-normal">
          <button type="button" className={`${btn} ${primary}`} disabled={!ready || busy} onClick={() => run.mutate()}>{run.isPending ? 'Running…' : 'Run'}</button>
          {canEdit && (
            <>
              <button type="button" className={plain} disabled={!data || selected.length === 0 || applied || data.published || busy} onClick={() => update.mutate()} title={applied ? 'Already applied: reverse it first' : undefined}>Update</button>
              <button type="button" className={plain} disabled={!applied || (data?.published ?? false) || busy} onClick={() => void askConfirm('Reverse the latest moderation for this batch, degree and semester?', { danger: true }).then((ok) => ok && reverse.mutate())}>Reverse</button>
            </>
          )}
          <button type="button" className={plain} disabled={!data} onClick={() => window.print()}>PDF</button>
        </span>
      </div>

      <div className="flex min-h-0 flex-col overflow-y-auto pb-3 xl:overflow-hidden print:block print:overflow-visible">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-end gap-x-4 gap-y-3 border-b border-line px-3.5 py-3 print:hidden">
          <Field id="mo-cycle" label="Exam cycle">
            <select id="mo-cycle" className={inputCls} value={filter.cycleId ?? ''} onChange={(e) => set({ cycleId: Number(e.target.value) })}>
              {(start?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(start?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="mo-batch" label="Batch">
            <select id="mo-batch" className={inputCls} value={filter.batchYear ?? ''} onChange={(e) => set({ batchYear: Number(e.target.value) })}>
              {(start?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field id="mo-level" label="Degree">
            <select id="mo-level" className={inputCls} value={filter.levelId ?? ''} onChange={(e) => set({ levelId: Number(e.target.value) })}>
              {(start?.levels ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
          <Field id="mo-sem" label="Semester">
            <select id="mo-sem" className={inputCls} value={filter.semesterNo ?? ''} onChange={(e) => set({ semesterNo: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <Field id="mo-allow" label="Marks allowed per semester">
            <input id="mo-allow" type="number" min={1} max={50} className={inputCls} value={filter.maxPerSemester} onChange={(e) => set({ maxPerSemester: Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
          <Field id="mo-subject" label="Subject to max. (optional)">
            <input id="mo-subject" type="number" min={1} max={50} className={inputCls} value={filter.maxPerSubject ?? ''} onChange={(e) => set({ maxPerSubject: e.target.value === '' ? null : Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad print:hidden">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}
        {note && <p role="status" className="m-3 rounded bg-tint px-3 py-2 text-[13px] print:hidden">{note}</p>}
        {data?.published && <p role="alert" className="m-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn print:hidden">The results of this exam cycle are published, so moderation cannot be changed.</p>}

        {stale || !data ? (
          <p className="p-4 text-muted">
            {screen.isLoading ? 'Loading…' : ready ? 'Change the choices above and choose Run to see who is eligible.' : 'Choose the exam cycle, batch, degree and semester.'}
          </p>
        ) : (
          <div className="flex min-h-0 flex-col px-3.5 py-3 xl:flex-1 print:block">
            <h2 className="hidden pb-2 text-base font-bold print:block">Moderation marks eligibility · batch {data.filter.batchYear} · semester {data.filter.semesterNo}</h2>
            <div className="mb-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-5">
              {[
                ['Total registered', data.summary.registered],
                ['Passed', data.summary.passedBefore],
                ['Pass %', data.summary.passPercentBefore],
                ['Beneficiary', data.summary.passedAfter],
                ['After moderation', `${data.summary.totalAfter} (${data.summary.passPercentAfter}%)`],
              ].map(([label, value]) => (
                <div key={label} className="rounded border border-line px-3 py-2">
                  <div className="text-xs text-muted">{label}</div>
                  <div className="font-semibold">{value}</div>
                </div>
              ))}
            </div>

            <div className="overflow-auto xl:max-h-56 xl:shrink-0 print:max-h-none">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Eligible students ({data.rows.length})</h3>
              {data.rows.length === 0 ? (
                <p className="text-[13px] text-muted">No student is eligible: eligible means exactly one failed subject in the semester, needing no more than the allowed marks.</p>
              ) : (
                <table className="w-full min-w-[900px] border-collapse text-[12.5px]">
                  <thead>
                    <tr>
                      {['S.No', 'Programme', 'Register Number', 'Sem.No', 'Sub.Code', 'CR', 'CIA Max', 'CIA Min', 'CIA Mark', 'ESE Max', 'ESE Min', 'ESE Mark', 'TOT Min', 'TOT Mark', 'REQ.', 'Applied'].map((h) => <th key={h} className={th}>{h}</th>)}
                      <th className={`${th} print:hidden`}>Selection</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={r.key} className={r.applied > 0 ? 'bg-warn-bg/40' : ''}>
                        <td className={`${td} text-center`}>{i + 1}</td>
                        <td className={td}>{r.branch}</td>
                        <td className={`${td} font-mono`}>{r.registerNo}</td>
                        <td className={`${td} text-center`}>{r.semesterNo}</td>
                        <td className={`${td} font-mono`}>{r.code}</td>
                        <td className={`${td} text-center`}>{num(r.credits)}</td>
                        <td className={`${td} text-center`}>{num(r.internalMax)}</td>
                        <td className={`${td} text-center`}>{num(r.internalMin)}</td>
                        <td className={`${td} text-center`}>{num(r.internalMark)}</td>
                        <td className={`${td} text-center`}>{num(r.externalMax)}</td>
                        <td className={`${td} text-center`}>{num(r.externalMin)}</td>
                        <td className={`${td} text-center`}>{num(r.externalMark)}</td>
                        <td className={`${td} text-center`}>{num(r.totalMin)}</td>
                        <td className={`${td} text-center`}>{num(r.totalMark)}</td>
                        <td className={`${td} text-center font-semibold`}>{r.required}</td>
                        <td className={`${td} text-center`}>{r.applied > 0 ? `+${r.applied}` : ''}</td>
                        <td className={`${td} text-center print:hidden`}>
                          <input type="checkbox" aria-label={`Select ${r.registerNo} ${r.code}`} checked={!untick.has(r.key)} disabled={!canEdit || applied} onChange={() => toggle(r.key)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 grid gap-4 xl:min-h-48 xl:flex-1 xl:grid-cols-2 xl:grid-rows-[minmax(0,1fr)] print:block">
              <Analysis title="Course-wise analysis" lines={data.course} labelHead="Programme" />
              <Analysis title="Subject-wise analysis" lines={data.subject} labelHead="Subject code" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
