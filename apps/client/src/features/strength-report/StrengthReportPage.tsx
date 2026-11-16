import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { CycleOption, StrengthData, StrengthScreen } from '@ems/shared';
import { api } from '../../lib/api';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;

const btn = 'rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg disabled:opacity-50';

/**
 * Student Strength Abstract: the students on the saved nominal rolls of an exam cycle, by programme and batch, with male,
 * female and total counts. The report follows the chosen cycle, so there is no separate Run step.
 */
export default function StrengthReportPage() {
  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const screen = useQuery({ queryKey: ['strength', 'screen'], queryFn: async () => (await api.get<StrengthScreen>('/student-strength/screen')).data });
  const start = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? start;
  const loaded = useQuery({
    queryKey: ['strength', 'data', cycleId],
    queryFn: async () => (await api.get<StrengthData>('/student-strength', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== start,
  });
  const data: StrengthData | undefined = cycleId === start ? screen.data : loaded.data;
  const cycle = screen.data?.cycles.find((c) => c.id === cycleId);
  const showNotStated = (data?.totals.notStated ?? 0) > 0;

  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/student-strength/export', { params: { cycleId }, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'student-strength.xlsx';
      link.click();
      URL.revokeObjectURL(url);
      setFailed(false);
    },
    onError: () => setFailed(true),
  });

  const th = 'px-2 py-1.5 font-bold';
  let emptyText = 'No students are on the nominal rolls of this exam cycle.';
  if (screen.isError) emptyText = 'Could not load this report.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';

  return (
    <section aria-label="Student strength abstract" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg print:hidden">
        <span>Student strength abstract</span>
        <span className="flex-1" />
        <span className="flex gap-2 normal-case tracking-normal">
          <button type="button" className={btn} disabled={!data || data.rows.length === 0 || download.isPending} onClick={() => download.mutate()}>Excel</button>
          <button type="button" className={btn} disabled={!data || data.rows.length === 0} onClick={() => window.print()}>PDF</button>
        </span>
      </div>

      <div className="min-h-0 overflow-y-auto pb-3">
        <div className="border-b border-line px-3.5 py-3 print:hidden">
          <label htmlFor="sr-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
          <select id="sr-cycle" className="w-full max-w-sm rounded border border-line bg-surface px-2 py-1.5" value={cycleId ?? ''} onChange={(e) => setCycleChoice(Number(e.target.value))}>
            {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
            {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
          </select>
        </div>

        {failed && <p role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad print:hidden">Could not export the report.</p>}

        {!data || data.rows.length === 0 ? (
          <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
        ) : (
          <div className="px-3.5 py-3">
            <h2 className="pb-2 text-base font-bold">Students strength · {cycle ? cycleLabel(cycle) : ''}</h2>
            <table className="w-full max-w-4xl border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-xs">
                  <th className={th}>S.No</th>
                  <th className={th}>Degree / Branch</th>
                  <th className={`${th} text-right`}>Batch</th>
                  <th className={`${th} text-right`}>M</th>
                  <th className={`${th} text-right`}>F</th>
                  {showNotStated && <th className={`${th} text-right`}>Not stated</th>}
                  <th className={`${th} text-right`}>TOT</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => (
                  <tr key={`${r.branchId}-${r.batchYear}`} className="border-t border-line">
                    <td className="px-2 py-1.5">{i + 1}</td>
                    <td className="px-2 py-1.5">{r.programme}</td>
                    <td className="px-2 py-1.5 text-right">{r.batchYear}</td>
                    <td className="px-2 py-1.5 text-right">{r.male}</td>
                    <td className="px-2 py-1.5 text-right">{r.female}</td>
                    {showNotStated && <td className="px-2 py-1.5 text-right">{r.notStated}</td>}
                    <td className="px-2 py-1.5 text-right font-semibold">{r.total}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-line font-bold">
                  <td className="px-2 py-1.5" colSpan={3}>Total</td>
                  <td className="px-2 py-1.5 text-right">{data.totals.male}</td>
                  <td className="px-2 py-1.5 text-right">{data.totals.female}</td>
                  {showNotStated && <td className="px-2 py-1.5 text-right">{data.totals.notStated}</td>}
                  <td className="px-2 py-1.5 text-right">{data.totals.total}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
