import { useEffect, useMemo, useState } from 'react';
import {
  paperKey,
  qpCodeLines,
  qpCodeOwners,
  type CycleOption,
  type ScheduleKindFilter,
  type ScheduleRegistrationFilter,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { askConfirm } from '../../lib/confirm';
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
 * Question Paper Code Assignment: every subject registered for in the exam cycle, once per department and batch of the
 * students who registered (the current batch as regular, older batches as arrear), with its question paper code.
 * A question paper code belongs to a subject code: typing it on one line fills every line with that subject code, and
 * it is kept for later exams, so a subject that comes back as an arrear already has it.
 */
export default function QpCodesPage() {
  const { can } = useAccess();
  const canEdit = can('qp-code-assignment', 'FULL');
  const s = useSchedule('qp-codes');

  const [branchId, setBranchId] = useState<number | null>(null);
  const [kind, setKind] = useState<ScheduleKindFilter>('BOTH');
  const [registration, setRegistration] = useState<ScheduleRegistrationFilter>('REGISTERED');
  const [onlyBlank, setOnlyBlank] = useState(false);

  const all = useMemo(() => qpCodeLines(s.rows, { branchId, kind, registration }), [s.rows, branchId, kind, registration]);
  // With "only those without a code" on, a line stays listed after you type its code (so it doesn't vanish mid-typing)
  // until the box is unticked or the cycle changes.
  const [seenBlank, setSeenBlank] = useState<Set<string>>(new Set());
  useEffect(() => setSeenBlank(new Set()), [onlyBlank, s.cycleId]);
  useEffect(() => {
    if (!onlyBlank) return;
    const fresh = all.filter((l) => l.row.qpCode.trim() === '' && !seenBlank.has(l.key)).map((l) => l.key);
    if (fresh.length > 0) setSeenBlank((old) => new Set([...old, ...fresh]));
  }, [all, onlyBlank, seenBlank]);
  const lines = onlyBlank ? all.filter((l) => l.row.qpCode.trim() === '' || seenBlank.has(l.key)) : all;
  const blankCodes = [...new Set(all.filter((l) => l.row.qpCode.trim() === '').map((l) => l.row.code))];
  const subjectCodes = new Set(all.map((l) => l.row.code)).size;
  // A code typed against two subject codes, among everything in the cycle (not only the lines shown).
  const clashes = useMemo(() => qpCodeOwners(s.rows.filter((r) => r.regular + r.arrear > 0 || r.qpCode !== '')), [s.rows]);
  const status = s.dirty ? 'EDITING' : s.saved ? 'SAVED' : '';

  /** Sets the code of a subject code: every subject of the cycle with that code, in every department. */
  const setCode = (subjectCode: string, qpCode: string) =>
    s.editMany(
      s.rows.filter((r) => r.code === subjectCode).map((r) => r.subjectId),
      { qpCode },
    );

  const save = () => {
    if (clashes.size > 0) {
      const [qp, codes] = [...clashes][0] as [string, string[]];
      s.setErrors([`Question paper code ${qp.toUpperCase()} is typed against subject codes ${codes.join(', ')}. A question paper code belongs to one subject code.`]);
      return;
    }
    s.save();
  };

  let emptyText = 'No subjects match these filters.';
  if (s.screen.isError) emptyText = 'Could not load this screen.';
  else if (s.screen.isLoading) emptyText = 'Loading…';
  else if (s.cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (s.rows.length === 0) emptyText = 'No subjects are set up for this exam cycle yet.';
  else if (registration === 'REGISTERED' && s.rows.every((r) => r.regular + r.arrear === 0)) emptyText = 'Nobody has registered for any subject in this cycle yet. Build the nominal roll first, or choose "Both" above.';
  else if (onlyBlank && all.length > 0) emptyText = 'Every subject shown has a question paper code.';

  return (
    <section aria-label="Question paper code assignment" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Question paper codes</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        {canEdit && (
          <span className="flex gap-2 normal-case tracking-normal">
            <button
              type="button"
              disabled={lines.every((l) => l.row.qpCode === '') || s.saving}
              onClick={() => void askConfirm(`Clear the question paper codes of the ${lines.length} lines shown? They are also forgotten for later exams.`, { danger: true }).then((ok) => ok && [...new Set(lines.map((l) => l.row.code))].forEach((code) => setCode(code, '')))}
              className={`${btn} border-line bg-surface text-fg`}
            >
              Clear codes
            </button>
            <button type="button" disabled={!s.dirty || s.saving} onClick={s.reset} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!s.dirty || s.saving} onClick={save} className={`${btn} ${primary}`}>
              {s.saving ? 'Saving…' : 'Save'}
            </button>
          </span>
        )}
      </div>

      <div className="min-h-0 pb-2 lg:overflow-y-auto">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3 border-b border-line px-3.5 py-3">
          <div>
            <label htmlFor="qp-cycle" className="mb-0.5 block text-xs text-muted">For the exams held</label>
            <select
              id="qp-cycle"
              className={selectCls}
              value={s.cycleId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value);
                void (async () => (!s.dirty || (await askConfirm('Discard your unsaved changes?'))) && s.chooseCycle(id))();
              }}
            >
              {s.cycles.length === 0 && <option value="">No exam cycles yet</option>}
              {s.cycles.map((c) => (
                <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="qp-branch" className="mb-0.5 block text-xs text-muted">Course</label>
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
              <option value="ARREAR">Arrears</option>
              <option value="REGULAR">Regulars</option>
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
          <label className="flex items-end gap-1.5 pb-1.5 text-[13px]">
            <input type="checkbox" checked={onlyBlank} onChange={(e) => setOnlyBlank(e.target.checked)} /> Only those without a Q.P. code
          </label>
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

        {lines.length === 0 ? (
          <p className="p-4 text-muted">{s.loading ? 'Loading…' : emptyText}</p>
        ) : (
          <fieldset disabled={!canEdit} className="min-w-0">
            <p className="px-3.5 pt-3 text-[12.5px] text-muted">
              {lines.length} lines · {subjectCodes} subject codes · <span className={blankCodes.length > 0 ? 'font-semibold text-warn' : ''}>{blankCodes.length} without a question paper code</span>. A
              question paper code belongs to its subject code: it fills every line with that subject code, and is kept for later exams.
            </p>
            <div className="overflow-x-auto px-3.5 py-3">
              <table className="w-full min-w-[860px] border-collapse text-[13px]">
                <thead>
                  <tr className="bg-tint text-left text-xs text-tint-fg">
                    <th className="px-2 py-1.5 text-right font-bold">S.No</th>
                    <th className="px-2 py-1.5 font-bold">Course</th>
                    <th className="px-2 py-1.5 font-bold">Batch</th>
                    <th className="px-2 py-1.5 font-bold">Name of the subject</th>
                    <th className="px-2 py-1.5 text-center font-bold">Sem</th>
                    <th className="px-2 py-1.5 text-center font-bold" title="Students of the batch registered in the nominal roll / students of the batch who write it">Units</th>
                    <th className="px-2 py-1.5 font-bold">Sub. code</th>
                    <th className="px-2 py-1.5 font-bold">Q.P. code</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const owners = clashes.get(paperKey(l.row.qpCode));
                    const blank = l.row.qpCode.trim() === '';
                    return (
                      <tr key={l.key} className="border-t border-line">
                        <td className="px-2 py-1 text-right tabular-nums text-muted">{i + 1}</td>
                        <td className="px-2 py-1" title={l.row.branch}>{l.row.branchCode}</td>
                        <td className="px-2 py-1 whitespace-nowrap">
                          {l.batchYear ?? '—'}
                          {l.kind === 'ARREAR' && <span className="ml-1.5 rounded bg-warn-bg px-1 text-[10.5px] font-semibold text-warn">Arrear</span>}
                        </td>
                        <td className="px-2 py-1">{l.row.name}</td>
                        <td className="px-2 py-1 text-center tabular-nums">{l.row.semesterNo}</td>
                        <td className="px-2 py-1 text-center">
                          <span className="inline-block min-w-14 rounded border border-line bg-surface-2 px-1.5 text-xs tabular-nums">
                            {l.registered} / {l.eligible}
                          </span>
                        </td>
                        <td className="px-2 py-1 font-mono text-xs">{l.row.code}</td>
                        <td className="px-2 py-1">
                          <input
                            aria-label={`Q.P. code of ${l.row.code}, ${l.row.branchCode} ${l.batchYear ?? ''}`}
                            aria-invalid={owners !== undefined}
                            className={`w-36 rounded border bg-surface px-2 py-1 font-mono text-xs ${owners ? 'border-bad text-bad' : blank ? 'border-warn' : 'border-line'}`}
                            maxLength={30}
                            value={l.row.qpCode}
                            onChange={(e) => setCode(l.row.code, e.target.value)}
                          />
                          {owners && <div className="text-[11px] text-bad">Also typed for {owners.filter((c) => c !== l.row.code).join(', ')}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </fieldset>
        )}
      </div>
    </section>
  );
}
