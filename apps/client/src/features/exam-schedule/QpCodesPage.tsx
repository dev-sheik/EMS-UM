import { useMemo, useState } from 'react';
import { filterScheduleRows, type CycleOption, type ScheduleKindFilter, type ScheduleRegistrationFilter } from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { useSchedule } from './useSchedule';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

/**
 * Question Paper Code Assignment: the subjects of an exam cycle, each with its question paper code. Subjects given the
 * same code are one paper. The Exam Timetable screen reads and writes the same codes.
 */
export default function QpCodesPage() {
  const { can } = useAccess();
  const canEdit = can('qp-code-assignment', 'FULL');
  const s = useSchedule('qp-codes');

  const [branchId, setBranchId] = useState<number | null>(null);
  const [kind, setKind] = useState<ScheduleKindFilter>('BOTH');
  const [registration, setRegistration] = useState<ScheduleRegistrationFilter>('REGISTERED');

  const shown = useMemo(() => filterScheduleRows(s.rows, { branchId, batchYear: null, kind, registration }), [s.rows, branchId, kind, registration]);
  const blank = shown.filter((r) => r.qpCode.trim() === '');
  const status = s.dirty ? 'EDITING' : s.saved ? 'SAVED' : '';

  let emptyText = 'No subjects match these filters.';
  if (s.screen.isError) emptyText = 'Could not load this screen.';
  else if (s.screen.isLoading) emptyText = 'Loading…';
  else if (s.cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (s.rows.length === 0) emptyText = 'No subjects are set up for this exam cycle yet.';
  else if (registration === 'REGISTERED' && s.rows.every((r) => r.regular + r.arrear === 0)) emptyText = 'Nobody has registered for any subject in this cycle yet. Build the nominal roll first, or choose "Both" above.';

  return (
    <section aria-label="Question paper code assignment" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Question paper codes</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        {canEdit && (
          <span className="flex gap-2 normal-case tracking-normal">
            <button type="button" disabled={blank.length === 0 || s.saving} onClick={() => blank.forEach((r) => s.edit(r.subjectId, { qpCode: r.code }))} className={`${btn} border-line bg-surface text-fg`} title="Give every blank row its own subject code as the question paper code">
              Use subject code
            </button>
            <button
              type="button"
              disabled={shown.every((r) => r.qpCode === '') || s.saving}
              onClick={() => window.confirm(`Clear the question paper code of the ${shown.length} subjects shown?`) && shown.forEach((r) => s.edit(r.subjectId, { qpCode: '' }))}
              className={`${btn} border-line bg-surface text-fg`}
            >
              Clear codes
            </button>
            <button type="button" disabled={!s.dirty || s.saving} onClick={s.reset} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!s.dirty || s.saving} onClick={s.save} className={`${btn} ${primary}`}>
              {s.saving ? 'Saving…' : 'Save'}
            </button>
          </span>
        )}
      </div>

      <div className="min-h-0 pb-2 lg:overflow-y-auto">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3 border-b border-line px-3.5 py-3">
          <div>
            <label htmlFor="qp-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
            <select
              id="qp-cycle"
              className={selectCls}
              value={s.cycleId ?? ''}
              onChange={(e) => (!s.dirty || window.confirm('Discard your unsaved changes?')) && s.chooseCycle(Number(e.target.value))}
            >
              {s.cycles.length === 0 && <option value="">No exam cycles yet</option>}
              {s.cycles.map((c) => (
                <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qp-branch" className="mb-0.5 block text-xs text-muted">Programme / branch</label>
            <select id="qp-branch" className={selectCls} value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {s.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qp-kind" className="mb-0.5 block text-xs text-muted">Subjects</label>
            <select id="qp-kind" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as ScheduleKindFilter)}>
              <option value="BOTH">Both</option>
              <option value="REGULAR">Regulars</option>
              <option value="ARREAR">Arrears</option>
            </select>
          </div>
          <div>
            <label htmlFor="qp-registration" className="mb-0.5 block text-xs text-muted">Students</label>
            <select id="qp-registration" className={selectCls} value={registration} onChange={(e) => setRegistration(e.target.value as ScheduleRegistrationFilter)}>
              <option value="REGISTERED">Registered</option>
              <option value="UNREGISTERED">Unregistered</option>
              <option value="BOTH">Both</option>
            </select>
          </div>
        </div>

        {s.errors.length > 0 && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">
              {s.errors.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {shown.length === 0 ? (
          <p className="p-4 text-muted">{s.loading ? 'Loading…' : emptyText}</p>
        ) : (
          <fieldset disabled={!canEdit} className="contents">
            <p className="px-3.5 pt-3 text-[12.5px] text-muted">
              {shown.length} subjects · {blank.length} without a question paper code. Subjects given the same code are one paper.
            </p>
            <div className="overflow-x-auto px-3.5 py-3">
              <table className="w-full min-w-[760px] border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-fg">
                    <th className="px-2 py-1.5 font-bold">S.No</th>
                    <th className="px-2 py-1.5 font-bold">Course</th>
                    <th className="px-2 py-1.5 font-bold">Batch</th>
                    <th className="px-2 py-1.5 font-bold">Sem</th>
                    <th className="px-2 py-1.5 font-bold">Sub. code</th>
                    <th className="px-2 py-1.5 font-bold">Name of the subject</th>
                    <th className="px-2 py-1.5 text-right font-bold">Units</th>
                    <th className="px-2 py-1.5 font-bold">Q.P. code</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr key={r.subjectId} className="border-t border-line">
                      <td className="px-2 py-1.5">{i + 1}</td>
                      <td className="px-2 py-1.5">{r.branch}</td>
                      <td className="px-2 py-1.5">{r.batches.length > 0 ? r.batches.join(', ') : r.subjectYear}</td>
                      <td className="px-2 py-1.5">{r.semesterNo}</td>
                      <td className="px-2 py-1.5 font-mono text-xs">{r.code}</td>
                      <td className="px-2 py-1.5">{r.name}</td>
                      <td className="px-2 py-1.5 text-right">{r.regular + r.arrear}</td>
                      <td className="px-2 py-1.5">
                        <input
                          aria-label={`Q.P. code of ${r.code}`}
                          className="w-36 rounded border border-line bg-surface px-2 py-1 font-mono text-xs"
                          maxLength={30}
                          value={r.qpCode}
                          onChange={(e) => s.edit(r.subjectId, { qpCode: e.target.value })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
        )}
      </div>
    </section>
  );
}
