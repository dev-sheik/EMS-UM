import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  filterScheduleRows,
  isWrittenCategory,
  paperKey,
  scheduleAbstract,
  type CycleOption,
  type ExamSession,
  type ScheduleGenerateResult,
  type ScheduleHoliday,
  type ScheduleKindFilter,
  type ScheduleRow,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { errorLines, splitErrors } from '../../lib/errors';
import { FieldError } from '../../components/FieldError';
import TimetableCheck from './TimetableCheck';
import { useSchedule } from './useSchedule';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
const shortDate = (iso: string) => iso.split('-').reverse().join('-');
const addDays = (iso: string, days: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const small = 'rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50';
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

interface PanelProps {
  title: string;
  /** Which count the "Total" column shows. */
  count: 'regular' | 'arrear';
  rows: ScheduleRow[];
  picked: Set<number>;
  onPick: (ids: number[], on: boolean) => void;
  holidays: Map<string, ScheduleHoliday>;
  onEdit: (subjectId: number, patch: { qpCode?: string; examDate?: string; session?: ExamSession | null }) => void;
}

function Panel({ title, count, rows, picked, onPick, holidays, onEdit }: Readonly<PanelProps>) {
  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.subjectId));
  return (
    <div className="min-w-0 rounded border border-line">
      <div className="flex items-center gap-2 border-b border-line bg-tint px-3 py-1.5 text-[12.5px] font-semibold text-tint-fg">
        <span className="flex-1">{title}</span>
        <span className="font-normal">{rows.length} subjects</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[13px]">
          <thead>
            <tr className="text-left text-xs text-fg">
              <th className="px-2 py-1.5">
                <input type="checkbox" aria-label={`Select all in ${title}`} checked={allPicked} onChange={(e) => onPick(rows.map((r) => r.subjectId), e.target.checked)} />
              </th>
              <th className="px-2 py-1.5 font-bold">Sem</th>
              <th className="px-2 py-1.5 font-bold">Code</th>
              <th className="px-2 py-1.5 font-bold">Subject name</th>
              <th className="px-2 py-1.5 text-right font-bold">Total</th>
              <th className="px-2 py-1.5 font-bold">Q.P. code</th>
              <th className="px-2 py-1.5 font-bold">Exam date</th>
              <th className="px-2 py-1.5 font-bold">Session</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const holiday = r.examDate === '' ? undefined : holidays.get(r.examDate);
              return (
                <tr key={r.subjectId} className="border-t border-line">
                  <td className="px-2 py-1.5">
                    <input type="checkbox" aria-label={`Select ${r.code}`} checked={picked.has(r.subjectId)} onChange={(e) => onPick([r.subjectId], e.target.checked)} />
                  </td>
                  <td className="px-2 py-1.5">{r.semesterNo}</td>
                  <td className="px-2 py-1.5 font-mono text-xs">{r.code}</td>
                  <td className="px-2 py-1.5">
                    {r.name}
                    {!isWrittenCategory(r.category) && (
                      <span className="ml-1.5 rounded border border-dashed border-line px-1 text-[10.5px] text-muted" title="Not a written examination: Generate leaves it out">
                        Practical
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-right">{r[count]}</td>
                  <td className="px-2 py-1.5">
                    <input aria-label={`Q.P. code of ${r.code}`} className="w-28 rounded border border-line bg-surface px-2 py-1 font-mono text-xs" maxLength={30} value={r.qpCode} onChange={(e) => onEdit(r.subjectId, { qpCode: e.target.value })} />
                  </td>
                  <td className="px-2 py-1.5">
                    <input aria-label={`Exam date of ${r.code}`} type="date" className="rounded border border-line bg-surface px-2 py-1" value={r.examDate} onChange={(e) => onEdit(r.subjectId, { examDate: e.target.value })} />
                    {r.examDate !== '' && <span className="ml-1.5 text-xs text-muted">{dayOf(r.examDate)}</span>}
                    {holiday && <div className="text-xs text-warn">Holiday: {holiday.nature}{holiday.isFullDay ? '' : ' (part of the day)'}</div>}
                  </td>
                  <td className="px-2 py-1.5">
                    <select aria-label={`Session of ${r.code}`} className="rounded border border-line bg-surface px-2 py-1" value={r.session ?? ''} onChange={(e) => onEdit(r.subjectId, { session: e.target.value === '' ? null : (e.target.value as ExamSession) })}>
                      <option value="">—</option>
                      {EXAM_SESSIONS.map((x) => (
                        <option key={x.value} value={x.value}>{x.label}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-3 text-muted">No subjects.</p>}
      </div>
    </div>
  );
}

/**
 * Exam Timetable: question paper codes, exam dates and sessions for the subjects of an exam cycle, with current subjects
 * and arrear subjects in separate panels. It reads and writes the same entries as the Question Paper Code Assignment screen.
 */
export default function ExamTimetablePage() {
  const { can } = useAccess();
  const canEdit = can('exam-timetable', 'FULL');
  const s = useSchedule('exam-timetable');

  const [batchYear, setBatchYear] = useState<number | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [kind, setKind] = useState<ScheduleKindFilter>('BOTH');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [bulkDate, setBulkDate] = useState('');
  const [bulkSession, setBulkSession] = useState<'' | ExamSession>('');
  const [shiftBy, setShiftBy] = useState('1');
  const [showAbstract, setShowAbstract] = useState(false);
  const queryClient = useQueryClient();
  const [startDates, setStartDates] = useState<Record<number, string>>({});
  const [showStarts, setShowStarts] = useState(false);
  const [allStart, setAllStart] = useState('');
  const [replace, setReplace] = useState(false);
  const [gapDays, setGapDays] = useState('0');
  const [seats, setSeats] = useState('');
  const [notice, setNotice] = useState<string[]>([]);
  const [view, setView] = useState<'subjects' | 'check'>('subjects');
  /** Validation messages shown beside the control they belong to: 'gapDays', 'seatsPerSession' and 'start:<branch id>'. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearField = (key: string) => setFieldErrors(({ [key]: _gone, ...rest }) => rest);

  const storedStarts = useMemo(() => Object.fromEntries((s.data?.starts ?? []).map((x) => [x.branchId, x.date])) as Record<number, string>, [s.data]);
  // The start dates shown follow what is stored, until the user edits one.
  useEffect(() => setStartDates(storedStarts), [storedStarts]);
  const startsDirty = s.branches.some((b) => (startDates[b.id] ?? '') !== (storedStarts[b.id] ?? ''));

  const holidays = useMemo(() => new Map((s.data?.holidays ?? []).map((h) => [h.date, h])), [s.data]);
  const batches = useMemo(() => [...new Set(s.rows.flatMap((r) => r.batches))].sort((a, b) => b - a), [s.rows]);
  const filtered = useMemo(() => filterScheduleRows(s.rows, { branchId, batchYear, kind, registration: 'REGISTERED' }), [s.rows, branchId, batchYear, kind]);
  const current = filtered.filter((r) => r.regular > 0 && kind !== 'ARREAR');
  const arrears = filtered.filter((r) => r.arrear > 0 && kind !== 'REGULAR');
  const abstract = useMemo(() => scheduleAbstract(s.rows), [s.rows]);

  const target = picked.size > 0 ? [...picked] : filtered.map((r) => r.subjectId);
  const targetNote = picked.size > 0 ? `the ${picked.size} selected subjects` : `all ${filtered.length} subjects shown`;
  const pick = (ids: number[], on: boolean) =>
    setPicked((current_) => {
      const next = new Set(current_);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  /** The other subjects that are the same paper (they share a question paper code) as this one. */
  const siblingsOf = (r: ScheduleRow) => (paperKey(r.qpCode) === '' ? [] : s.rows.filter((o) => o.subjectId !== r.subjectId && paperKey(o.qpCode) === paperKey(r.qpCode)));

  /**
   * A manual change of date or session. A common paper (one shared by several departments) that already has a date is
   * held there for all of them: changing it is refused, and has to start from clearing its dates.
   */
  const changeBy = (ids: number[], patch: { qpCode?: string; examDate?: string; session?: ExamSession | null }) => {
    const refused: string[] = [];
    for (const id of ids) {
      const row = s.rows.find((r) => r.subjectId === id);
      if (!row) continue;
      const movesDate = patch.examDate !== undefined && patch.examDate !== '' && row.examDate !== '' && patch.examDate !== row.examDate;
      const movesSession = patch.session !== undefined && patch.session !== null && row.session !== null && patch.session !== row.session;
      const others = siblingsOf(row);
      if ((movesDate || movesSession) && others.length > 0) {
        refused.push(`${row.code} is a common paper with ${others.map((o) => o.code).join(', ')}`);
        continue;
      }
      s.edit(id, patch);
    }
    if (refused.length > 0) {
      const shown = refused.slice(0, 3).join('; ');
      s.setErrors([`${shown}${refused.length > 3 ? `; and ${refused.length - 3} more` : ''}. Common papers keep one date and session in every department, so they cannot be changed one by one. Clear the dates of the paper first, then set it again.`]);
    } else if (s.errors.length > 0) s.setErrors([]);
  };

  const generate = useMutation({
    onMutate: () => (clearField('gapDays'), clearField('seatsPerSession')),
    mutationFn: async () =>
      (
        await api.post<ScheduleGenerateResult>('/exam-timetable/generate', {
          cycleId: s.cycleId,
          branchId,
          batchYear,
          kind,
          replace,
          gapDays: Number(gapDays) || 0,
          seatsPerSession: seats.trim() === '' ? null : Number(seats),
        })
      ).data,
    onSuccess: (result) => {
      s.setErrors([]);
      for (const e of result.entries) s.edit(e.subjectId, { examDate: e.examDate, session: e.session });
      const placed = new Set(result.entries.map((e) => e.subjectId)).size;
      setNotice([
        placed === 0 && result.unplaced.length === 0
          ? 'Nothing to schedule: every written paper shown already has a date. Tick "Schedule again" to replace them.'
          : `${placed} subject${placed === 1 ? '' : 's'} scheduled. Check them under "Clash check", then Save.`,
        ...result.unplaced.map((u) => `Not placed: ${u.subjects.join(', ')} (${u.reason}).`),
        ...(result.skipped > 0 ? [`${result.skipped} practical or project paper${result.skipped === 1 ? ' was' : 's were'} left out: they are not written examinations. Set their dates by hand if needed.`] : []),
        ...result.warnings.map((w) => `Already set, and clashing: ${w}. Tick "Schedule again" to move them.`),
      ]);
    },
    onError: (error) => {
      setNotice([]);
      const split = splitErrors(error, ['gapDays', 'seatsPerSession']);
      setFieldErrors((old) => ({ ...old, ...split.fields }));
      s.setErrors(split.general);
    },
  });

  const saveStarts = useMutation({
    onMutate: () => setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !key.startsWith('start:')))),
    mutationFn: async () =>
      (await api.put('/exam-timetable/starts', { cycleId: s.cycleId, starts: s.branches.map((b) => ({ branchId: b.id, date: startDates[b.id] ?? '' })) })).data,
    onSuccess: async () => {
      s.setErrors([]);
      await queryClient.invalidateQueries({ queryKey: ['exam-timetable'] });
    },
    onError: (error) => {
      // The server names a start date as "starts.<position>.date", in the order of the departments sent.
      const split = splitErrors(error, s.branches.map((_, i) => `starts.${i}.date`));
      const byBranch = Object.fromEntries(Object.entries(split.fields).map(([key, message]) => [`start:${s.branches[Number(key.split('.')[1])]?.id}`, message]));
      setFieldErrors((old) => ({ ...old, ...byBranch }));
      s.setErrors(split.general);
    },
  });

  const download = useMutation({
    mutationFn: async () => {
      const params = { cycleId: s.cycleId, ...(branchId !== null && { branchId }), ...(batchYear !== null && { batchYear }), kind };
      return (await api.get<Blob>('/exam-timetable/export', { params, responseType: 'blob' })).data;
    },
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'exam-timetable.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => s.setErrors(['Could not export the timetable.']),
  });

  const save = async () => {
    // Dates changed in this edit that fall on a holiday (a Sunday included) need a second look.
    const stored = new Map((s.data?.rows ?? []).map((r) => [r.subjectId, r.examDate]));
    const onHoliday = s.rows.filter((r) => r.examDate !== '' && r.examDate !== stored.get(r.subjectId) && holidays.has(r.examDate));
    if (onHoliday.length > 0) {
      const first = onHoliday[0] as ScheduleRow;
      const h = holidays.get(first.examDate) as ScheduleHoliday;
      if (!(await askConfirm(`${onHoliday.length} exam date${onHoliday.length === 1 ? '' : 's'} fall on a holiday, for example ${shortDate(first.examDate)} (${h.nature}). Save anyway?`))) return;
    }
    s.save();
  };

  const status = s.dirty ? 'EDITING' : s.saved ? 'SAVED' : '';
  const cycle = s.cycles.find((c) => c.id === s.cycleId);

  let emptyText = '';
  if (s.screen.isError) emptyText = 'Could not load this screen.';
  else if (s.screen.isLoading) emptyText = 'Loading…';
  else if (s.cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (filtered.length === 0) emptyText = 'No subjects have registered students in this cycle yet. Build the nominal roll first.';

  return (
    <section aria-label="Exam timetable" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full print:max-h-none print:border-0">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>Exam timetable</span>
        <span className="flex-1" />
        {status && <StatusBadge>{status}</StatusBadge>}
        <span className="flex gap-2 normal-case tracking-normal print:hidden">
          <button type="button" disabled={s.dirty || download.isPending || filtered.length === 0} onClick={() => download.mutate()} className={`${btn} border-line bg-surface text-fg`} title={s.dirty ? 'Save first to export' : 'Download the timetable and its abstract as an Excel file'}>
            Export
          </button>
          <button type="button" disabled={filtered.length === 0} onClick={() => window.print()} className={`${btn} border-line bg-surface text-fg`}>
            Print
          </button>
          <button type="button" aria-pressed={showAbstract} onClick={() => setShowAbstract(!showAbstract)} className={`${btn} border-line bg-surface text-fg`}>
            Abstract
          </button>
          {canEdit && (
            <>
              <button type="button" disabled={!s.dirty || s.saving} onClick={s.reset} className={`${btn} border-line bg-surface text-fg`}>
                Cancel
              </button>
              <button type="button" disabled={!s.dirty || s.saving} onClick={() => void save()} className={`${btn} ${primary}`}>
                {s.saving ? 'Saving…' : 'Save'}
              </button>
            </>
          )}
        </span>
      </div>

      <div className="min-h-0 pb-2 lg:overflow-y-auto print:overflow-visible">
        <div className="hidden px-3.5 pb-1 pt-3 print:block">
          <h1 className="text-base font-semibold">Examination timetable</h1>
          <p className="text-[13px]">{cycle ? cycleLabel(cycle).replace(' (current)', '') : ''}</p>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3 border-b border-line px-3.5 py-3 print:hidden">
          <div>
            <label htmlFor="tt-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
            <select id="tt-cycle" className={selectCls} value={s.cycleId ?? ''} onChange={(e) => {
                const id = Number(e.target.value);
                void (async () => (!s.dirty || (await askConfirm('Discard your unsaved changes?'))) && (s.chooseCycle(id), setPicked(new Set())))();
              }}>
              {s.cycles.length === 0 && <option value="">No exam cycles yet</option>}
              {s.cycles.map((c) => (
                <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tt-batch" className="mb-0.5 block text-xs text-muted">Batch</label>
            <select id="tt-batch" className={selectCls} value={batchYear ?? ''} onChange={(e) => setBatchYear(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {batches.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tt-branch" className="mb-0.5 block text-xs text-muted">Programme / branch</label>
            <select id="tt-branch" className={selectCls} value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">All</option>
              {s.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tt-kind" className="mb-0.5 block text-xs text-muted">Subjects</label>
            <select id="tt-kind" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as ScheduleKindFilter)}>
              <option value="BOTH">Both</option>
              <option value="REGULAR">Regulars</option>
              <option value="ARREAR">Arrears</option>
            </select>
          </div>
        </div>

        {notice.length > 0 && s.errors.length === 0 && (
          <div role="status" className="m-3 rounded border border-line bg-surface-2 px-3 py-2 text-[13px]">
            <ul className="list-disc pl-5">
              {notice.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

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

        {(s.data?.clashTotal ?? 0) > 0 && (
          <details className="m-3 rounded border border-warn bg-warn-bg px-3 py-2 text-[13px] text-warn print:hidden">
            <summary className="cursor-pointer font-medium">
              {s.data?.clashTotal} student{s.data?.clashTotal === 1 ? ' has' : 's have'} two different papers in the same session
            </summary>
            <ul className="mt-2 list-disc pl-5">
              {(s.data?.clashes ?? []).map((c) => (
                <li key={`${c.studentId}:${c.date}:${c.session}`}>
                  {c.name} ({c.registerNo}) · {shortDate(c.date)} {c.session === 'FORENOON' ? 'FN' : 'AN'} · {c.subjects.join(', ')}
                </li>
              ))}
            </ul>
            {(s.data?.clashTotal ?? 0) > (s.data?.clashes.length ?? 0) && <p className="mt-1">…and {(s.data?.clashTotal ?? 0) - (s.data?.clashes.length ?? 0)} more.</p>}
          </details>
        )}

        {showAbstract && (
          <div className="m-3 rounded border border-line">
            <div className="border-b border-line bg-tint px-3 py-1.5 text-[12.5px] font-semibold text-tint-fg">Abstract</div>
            {abstract.length === 0 ? (
              <p className="p-3 text-[13px] text-muted">No dates and sessions are set yet.</p>
            ) : (
              <table className="w-full max-w-xl border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-fg">
                    <th className="px-2 py-1.5 font-bold">Date</th>
                    <th className="px-2 py-1.5 font-bold">Day</th>
                    <th className="px-2 py-1.5 font-bold">Session</th>
                    <th className="px-2 py-1.5 text-right font-bold">Papers</th>
                    <th className="px-2 py-1.5 text-right font-bold">Students</th>
                  </tr>
                </thead>
                <tbody>
                  {abstract.map((a) => (
                    <tr key={`${a.date}${a.session}`} className="border-t border-line">
                      <td className="px-2 py-1.5">{shortDate(a.date)}</td>
                      <td className="px-2 py-1.5">{dayOf(a.date)}</td>
                      <td className="px-2 py-1.5">{a.session === 'FORENOON' ? 'FN' : 'AN'}</td>
                      <td className="px-2 py-1.5 text-right">{a.papers}</td>
                      <td className="px-2 py-1.5 text-right">{a.students}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <p className="p-4 text-muted">{s.loading ? 'Loading…' : emptyText}</p>
        ) : (
          <>
          <fieldset disabled={!canEdit} className="contents">
            {canEdit && (
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-line px-3.5 py-3 print:hidden">
                <button type="button" disabled={generate.isPending || s.loading || s.saving || startsDirty} onClick={() => generate.mutate()} className={`${btn} ${primary}`} title={startsDirty ? 'Save the start dates first' : 'Place the subjects shown on dates, from the start date of their department'}>
                  {generate.isPending ? 'Scheduling…' : 'Generate timetable'}
                </button>
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Schedule again (replace dates already set)
                </label>
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-muted" title="Free days a student gets between two regular papers">
                    Days between papers
                    <input type="number" min={0} max={7} aria-invalid={fieldErrors.gapDays ? true : undefined} className="w-14 rounded border border-line bg-surface px-1.5 py-0.5 text-fg" value={gapDays} onChange={(e) => (setGapDays(e.target.value), clearField('gapDays'))} />
                  </label>
                  <FieldError message={fieldErrors.gapDays} />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs text-muted" title="The most students the halls seat in one session; leave blank for no limit">
                    Seats per session
                    <input type="number" min={1} placeholder="No limit" aria-invalid={fieldErrors.seatsPerSession ? true : undefined} className="w-24 rounded border border-line bg-surface px-1.5 py-0.5 text-fg" value={seats} onChange={(e) => (setSeats(e.target.value), clearField('seatsPerSession'))} />
                  </label>
                  <FieldError message={fieldErrors.seatsPerSession} />
                </div>
                <button type="button" aria-expanded={showStarts} onClick={() => setShowStarts(!showStarts)} className={small}>
                  Start dates{startsDirty ? ' (unsaved)' : ''}
                </button>
                <span className="text-xs text-muted">Regulars go in the forenoon, arrears in the afternoon; common subjects share one date in every department.</span>
              </div>
            )}
            {showStarts && (
              <div className="border-b border-line px-3.5 py-3 print:hidden">
                <p className="mb-2 text-xs text-muted">The date each department's examinations start. Timetables are scheduled from it, skipping Sundays and holidays.</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-5 gap-y-2">
                  {s.branches.map((b) => (
                    <div key={b.id}>
                      <label className="flex items-center gap-2 text-[13px]">
                        <span className="min-w-0 flex-1 truncate" title={b.name}>{b.name}</span>
                        <input aria-label={`Start date of ${b.name}`} type="date" aria-invalid={fieldErrors[`start:${b.id}`] ? true : undefined} className="rounded border border-line bg-surface px-2 py-1" value={startDates[b.id] ?? ''} onChange={(e) => (setStartDates({ ...startDates, [b.id]: e.target.value }), clearField(`start:${b.id}`))} />
                      </label>
                      <FieldError message={fieldErrors[`start:${b.id}`]} />
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input aria-label="One start date for every department" type="date" className="rounded border border-line bg-surface px-2 py-1" value={allStart} onChange={(e) => setAllStart(e.target.value)} />
                  <button type="button" disabled={allStart === ''} onClick={() => (setStartDates(Object.fromEntries(s.branches.map((b) => [b.id, allStart]))), setFieldErrors(() => ({})))} className={small}>Use for all departments</button>
                  <span className="flex-1" />
                  <button type="button" disabled={!startsDirty || saveStarts.isPending} onClick={() => saveStarts.mutate()} className={`${btn} ${primary}`}>
                    {saveStarts.isPending ? 'Saving…' : 'Save start dates'}
                  </button>
                </div>
              </div>
            )}
            {canEdit && (
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-line px-3.5 py-3 print:hidden">
                <span className="text-xs text-muted">Changes apply to {targetNote}:</span>
                <div>
                  <label htmlFor="tt-bulk-date" className="mb-0.5 block text-xs text-muted">Exam date</label>
                  <div className="flex gap-1.5">
                    <input id="tt-bulk-date" type="date" className="rounded border border-line bg-surface px-2 py-1" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} />
                    <button type="button" disabled={bulkDate === ''} onClick={() => changeBy(target, { examDate: bulkDate })} className={small}>Set date</button>
                  </div>
                </div>
                <div>
                  <label htmlFor="tt-shift" className="mb-0.5 block text-xs text-muted">Move dates by (days)</label>
                  <div className="flex gap-1.5">
                    <input id="tt-shift" type="number" className="w-20 rounded border border-line bg-surface px-2 py-1" value={shiftBy} onChange={(e) => setShiftBy(e.target.value)} />
                    <button
                      type="button"
                      disabled={!Number.isInteger(Number(shiftBy)) || Number(shiftBy) === 0}
                      onClick={() => target.forEach((id) => {
                        const row = s.rows.find((r) => r.subjectId === id);
                        if (row && row.examDate !== '') changeBy([id], { examDate: addDays(row.examDate, Number(shiftBy)) });
                      })}
                      className={small}
                    >
                      Move
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="tt-bulk-session" className="mb-0.5 block text-xs text-muted">Session</label>
                  <div className="flex gap-1.5">
                    <select id="tt-bulk-session" className="rounded border border-line bg-surface px-2 py-1" value={bulkSession} onChange={(e) => setBulkSession(e.target.value as '' | ExamSession)}>
                      <option value="">—</option>
                      {EXAM_SESSIONS.map((x) => (
                        <option key={x.value} value={x.value}>{x.label}</option>
                      ))}
                    </select>
                    <button type="button" disabled={bulkSession === ''} onClick={() => changeBy(target, { session: bulkSession === '' ? null : bulkSession })} className={small}>Set session</button>
                  </div>
                </div>
                <button type="button" onClick={() => void askConfirm(`Clear the question paper codes of ${targetNote}?`, { danger: true }).then((ok) => ok && s.editMany(target, { qpCode: '' }))} className={small}>Clear Q.P. codes</button>
                <button type="button" onClick={() => void askConfirm(`Clear the exam dates and sessions of ${targetNote}?`, { danger: true }).then((ok) => ok && s.editMany(target, { examDate: '', session: null }))} className={small}>Clear dates</button>
              </div>
            )}
          </fieldset>
            <div role="tablist" aria-label="View" className="flex gap-1 border-b border-line px-3.5 pt-2 print:hidden">
              {(
                [
                  ['subjects', 'Subjects'],
                  ['check', 'Clash check (calendar)'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={view === value}
                  onClick={() => setView(value)}
                  className={`-mb-px rounded-t border px-3 py-1 text-xs font-medium ${view === value ? 'border-line border-b-surface bg-surface text-fg' : 'border-transparent text-muted hover:text-fg'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {view === 'subjects' ? (
              <fieldset disabled={!canEdit} className="grid min-w-0 gap-3 px-3.5 py-3 xl:grid-cols-2 print:grid-cols-1">
                {kind !== 'ARREAR' && <Panel title="Current subjects" count="regular" rows={current} picked={picked} onPick={pick} holidays={holidays} onEdit={(id, patch) => changeBy([id], patch)} />}
                {kind !== 'REGULAR' && <Panel title="Arrear subjects" count="arrear" rows={arrears} picked={picked} onPick={pick} holidays={holidays} onEdit={(id, patch) => changeBy([id], patch)} />}
              </fieldset>
            ) : (
              <TimetableCheck cycleId={s.cycleId} rows={s.rows} branches={s.branches} branchId={branchId} dirty={s.dirty} />
            )}
          </>
        )}
      </div>
    </section>
  );
}
