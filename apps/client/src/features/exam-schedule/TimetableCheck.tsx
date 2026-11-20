import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  checkTimetable,
  type BranchOption,
  type CheckDay,
  type CheckIssue,
  type CheckPaper,
  type ScheduleRegistrations,
  type ScheduleRow,
  type ScheduleStudent,
} from '@ems/shared';
import { api } from '../../lib/api';

const shortDate = (iso: string) => iso.split('-').reverse().join('-');
const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A short name for a department: "B.E Computer Science Engineering" → "CSE". */
const abbr = (name: string) => {
  const words = name.replace(/^B\.?\s?E\.?\s+/i, '').split(/\s+/).filter((w) => w.length > 0 && !/^(and|of|the|&)$/i.test(w));
  if (words.length === 1) return (words[0] ?? '').slice(0, 5).toUpperCase();
  return words.map((w) => w[0]).join('').toUpperCase();
};

interface Ctx {
  branchName: Map<number, string>;
  papers: Map<string, CheckPaper>;
  student: Map<number, ScheduleStudent>;
}

/** One paper as a coloured chip: blue for regular, amber for arrear only, both for a paper with regular and arrear students. */
function PaperChip({ p, ctx, highlight }: Readonly<{ p: CheckPaper; ctx: Ctx; highlight?: boolean }>) {
  const common = p.branchIds.length > 1;
  const where = common ? `${p.branchIds.length} depts` : abbr(ctx.branchName.get(p.branchIds[0] ?? 0) ?? '');
  const tone =
    p.regular > 0 && p.arrear > 0
      ? 'border-brand bg-tint text-tint-fg shadow-[inset_-4px_0_0_var(--color-warn)]'
      : p.regular > 0
        ? 'border-brand bg-tint text-tint-fg'
        : 'border-warn bg-warn-bg text-warn';
  const title = [
    `${p.codes.join(', ')}: ${p.name}`,
    `Semester ${p.semesterNo}${p.qpCode ? ` · Q.P. ${p.qpCode}` : ''}`,
    common ? `Common paper: ${p.branchIds.map((b) => ctx.branchName.get(b) ?? b).join(', ')}` : (ctx.branchName.get(p.branchIds[0] ?? 0) ?? ''),
    `${p.regular} regular, ${p.arrear} arrear / improvement`,
    p.written ? '' : 'Practical or project: not a written paper',
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[11.5px] leading-tight ${tone} ${p.written ? '' : 'border-dashed'} ${highlight ? 'ring-2 ring-bad' : ''}`}
    >
      {common && <span aria-label="Common paper" className="font-bold">⇄</span>}
      <span className="font-semibold">{where}</span>
      <span className="opacity-70">S{p.semesterNo}</span>
      <span className="truncate font-mono">{p.codes[0]}{p.codes.length > 1 ? ` +${p.codes.length - 1}` : ''}</span>
      <span className="whitespace-nowrap opacity-80">
        {p.regular > 0 && `R${p.regular}`}
        {p.regular > 0 && p.arrear > 0 && ' '}
        {p.arrear > 0 && `A${p.arrear}`}
      </span>
    </span>
  );
}

function IssueLine({ issue, ctx }: Readonly<{ issue: CheckIssue; ctx: Ctx }>) {
  const st = ctx.student.get(issue.studentId);
  const part = (x: CheckIssue['papers'][number]) => {
    const p = ctx.papers.get(x.key);
    return (
      <>
        <b className="font-mono">{p?.codes[0]}</b> ({x.kind === 'REGULAR' ? 'regular' : 'arrear'}, {p?.session === 'FORENOON' ? 'FN' : 'AN'})
      </>
    );
  };
  return (
    <li>
      <b>{st?.name ?? `Student ${issue.studentId}`}</b> <span className="text-muted">({st?.registerNo}, sem {st?.semesterNo})</span>: {part(issue.papers[0])} and {part(issue.papers[1])}
      {' '}
      <span className="text-bad">{issue.reason === 'SAME_SESSION' ? '— two papers in one session' : '— a regular and an arrear paper on the same day'}</span>
    </li>
  );
}

/** One exam day broken down as a tree: department → forenoon / afternoon → papers. */
function DayTree({ day, ctx, issues, show }: Readonly<{ day: CheckDay; ctx: Ctx; issues: CheckIssue[]; show: (p: CheckPaper) => boolean }>) {
  const byBranch = new Map<number, { fn: CheckPaper[]; an: CheckPaper[] }>();
  for (const [list, slot] of [[day.forenoon, 'fn'], [day.afternoon, 'an']] as const) {
    for (const p of list.filter(show)) {
      for (const b of p.branchIds) {
        const node = byBranch.get(b) ?? { fn: [], an: [] };
        node[slot].push(p);
        byBranch.set(b, node);
      }
    }
  }
  const bad = new Set(issues.flatMap((i) => i.papers.map((x) => x.key)));
  return (
    <div className="space-y-2 px-2 py-2">
      {issues.length > 0 && (
        <div className="rounded border border-bad bg-bad-bg px-3 py-2 text-[12.5px]">
          <div className="mb-1 font-semibold text-bad">{plural(new Set(issues.map((i) => i.studentId)).size, 'student')} with a clash on {shortDate(day.date)}</div>
          <ul className="list-disc space-y-0.5 pl-5">
            {issues.slice(0, 50).map((i) => (
              <IssueLine key={`${i.studentId}${i.papers[0].key}${i.papers[1].key}`} issue={i} ctx={ctx} />
            ))}
          </ul>
          {issues.length > 50 && <p className="mt-1 text-muted">…and {issues.length - 50} more.</p>}
        </div>
      )}
      <ul className="space-y-1 text-[12.5px]">
        {[...byBranch.entries()]
          .sort((a, b) => (ctx.branchName.get(a[0]) ?? '').localeCompare(ctx.branchName.get(b[0]) ?? ''))
          .map(([b, node]) => (
            <li key={b} className="rounded border border-line">
              <div className="border-b border-line bg-surface-2 px-2 py-1 font-semibold">{ctx.branchName.get(b) ?? `Department ${b}`}</div>
              <div className="grid gap-x-3 px-2 py-1 sm:grid-cols-[auto_1fr]">
                <span className="text-muted">FN · regular</span>
                <span className="flex flex-wrap gap-1">{node.fn.length ? node.fn.map((p) => <PaperChip key={p.key} p={p} ctx={ctx} highlight={bad.has(p.key)} />) : <span className="text-muted">—</span>}</span>
                <span className="text-muted">AN · arrear</span>
                <span className="flex flex-wrap gap-1">{node.an.length ? node.an.map((p) => <PaperChip key={p.key} p={p} ctx={ctx} highlight={bad.has(p.key)} />) : <span className="text-muted">—</span>}</span>
              </div>
            </li>
          ))}
      </ul>
    </div>
  );
}

/** A student's own timetable: each of their exam dates, forenoon and afternoon, with a clash marked. */
function StudentTimetable({ st, ctx, check }: Readonly<{ st: ScheduleStudent; ctx: Ctx; check: ReturnType<typeof checkTimetable> }>) {
  const mine = check.byStudent.get(st.id) ?? [];
  const clashes = check.issues.filter((i) => i.studentId === st.id);
  const dates = new Map<string, { fn: typeof mine; an: typeof mine }>();
  const undated: typeof mine = [];
  for (const x of mine) {
    const p = ctx.papers.get(x.key);
    if (!p || p.date === '' || p.session === null) {
      undated.push(x);
      continue;
    }
    const d = dates.get(p.date) ?? { fn: [], an: [] };
    (p.session === 'FORENOON' ? d.fn : d.an).push(x);
    dates.set(p.date, d);
  }
  const badDates = new Set(clashes.map((c) => c.date));
  const cell = (list: typeof mine) =>
    list.length === 0 ? (
      <span className="text-muted">—</span>
    ) : (
      <span className="flex flex-col gap-0.5">
        {list.map((x) => {
          const p = ctx.papers.get(x.key)!;
          return (
            <span key={x.key} className="flex flex-wrap items-center gap-1">
              <span className={`rounded px-1 text-[10.5px] font-bold ${x.kind === 'REGULAR' ? 'bg-tint text-tint-fg' : 'bg-warn-bg text-warn'}`}>{x.kind === 'REGULAR' ? 'REGULAR' : 'ARREAR'}</span>
              <span className="font-mono text-xs">{p.codes[0]}</span>
              <span className="truncate">{p.name}</span>
              <span className="text-xs text-muted">S{p.semesterNo}</span>
            </span>
          );
        })}
      </span>
    );
  return (
    <div className="rounded border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-3 py-1.5 text-[13px]">
        <b>{st.name}</b>
        <span className="text-muted">{st.registerNo} · {ctx.branchName.get(st.branchId)} · {st.batchYear} batch · semester {st.semesterNo}</span>
        <span className="flex-1" />
        {clashes.length === 0 ? (
          <span className="rounded bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok">✓ No clash</span>
        ) : (
          <span className="rounded bg-bad-bg px-2 py-0.5 text-xs font-semibold text-bad">✕ {plural(badDates.size, 'day')} with a clash</span>
        )}
      </div>
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="text-left text-xs">
            <th className="w-28 px-2 py-1 font-bold">Date</th>
            <th className="px-2 py-1 font-bold">Forenoon</th>
            <th className="px-2 py-1 font-bold">Afternoon</th>
          </tr>
        </thead>
        <tbody>
          {[...dates.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, d]) => (
              <tr key={date} className={`border-t border-line align-top ${badDates.has(date) ? 'bg-bad-bg' : ''}`}>
                <td className="px-2 py-1 whitespace-nowrap">
                  {shortDate(date)} <span className="text-muted">{dayOf(date)}</span>
                  {badDates.has(date) && <div className="text-xs font-semibold text-bad">Clash</div>}
                </td>
                <td className="px-2 py-1">{cell(d.fn)}</td>
                <td className="px-2 py-1">{cell(d.an)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {undated.length > 0 && (
        <p className="border-t border-line px-2 py-1 text-xs text-warn">Not dated yet: {undated.map((x) => ctx.papers.get(x.key)?.codes[0]).join(', ')}</p>
      )}
    </div>
  );
}

interface Props {
  cycleId: number | null;
  /** The rows on screen, unsaved changes included. */
  rows: ScheduleRow[];
  branches: BranchOption[];
  branchId: number | null;
  dirty: boolean;
}

/**
 * Clash check: the timetable laid out as a calendar (one row per exam day, forenoon and afternoon side by side) with a
 * verdict for every day, a department-by-department tree for the day picked, and any student's own timetable. It checks
 * what is on screen, so a generated timetable can be checked before it is saved.
 */
export default function TimetableCheck({ cycleId, rows, branches, branchId, dirty }: Readonly<Props>) {
  const regs = useQuery({
    queryKey: ['exam-timetable', 'students', cycleId],
    queryFn: async () => (await api.get<ScheduleRegistrations>('/exam-timetable/students', { params: { cycleId } })).data,
    enabled: cycleId !== null,
  });
  const check = useMemo(() => checkTimetable(rows, regs.data), [rows, regs.data]);
  const ctx: Ctx = useMemo(
    () => ({
      branchName: new Map(branches.map((b) => [b.id, b.name])),
      papers: check.papers,
      student: new Map((regs.data?.students ?? []).map((s) => [s.id, s])),
    }),
    [branches, check, regs.data],
  );

  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState<number | null>(null);
  const [onlyClashes, setOnlyClashes] = useState(false);

  const inBranch = (studentId_: number) => branchId === null || ctx.student.get(studentId_)?.branchId === branchId;
  const show = (p: CheckPaper) => branchId === null || p.branchIds.includes(branchId);
  const issues = check.issues.filter((i) => inBranch(i.studentId));
  const clashStudents = [...new Set(issues.map((i) => i.studentId))];
  const days = check.days.filter((d) => d.forenoon.some(show) || d.afternoon.some(show));
  const undated = check.undated.filter(show);
  const checkedStudents = (regs.data?.students ?? []).filter((s) => inBranch(s.id)).length;

  const term = search.trim().toLowerCase();
  const matches = term.length < 2 ? [] : (regs.data?.students ?? []).filter((s) => inBranch(s.id) && (s.name.toLowerCase().includes(term) || s.registerNo.toLowerCase().includes(term))).slice(0, 8);
  const picked = studentId === null ? undefined : ctx.student.get(studentId);

  if (regs.isLoading) return <p className="p-4 text-muted">Loading the students of this cycle…</p>;
  if (regs.isError) return <p className="p-4 text-bad">Could not load the students of this cycle.</p>;

  const tile = (label: string, value: string | number, tone = '') => (
    <div className={`rounded border border-line px-3 py-2 ${tone}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );

  return (
    <div className="space-y-3 px-3.5 py-3">
      {issues.length === 0 ? (
        <div role="status" className="rounded border border-ok bg-ok-bg px-3 py-2 text-[13px] text-ok">
          <b>✓ No clashes.</b> No student has a regular and an arrear paper on the same day, or two papers in one session.
          {undated.length > 0 && ` ${plural(undated.length, 'paper')} still ${undated.length === 1 ? 'has' : 'have'} no date, so ${undated.length === 1 ? 'it is' : 'they are'} not checked yet.`}
          {dirty && ' This includes your unsaved changes.'}
        </div>
      ) : (
        <div role="alert" className="rounded border border-bad bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>✕ {plural(clashStudents.length, 'student')} {clashStudents.length === 1 ? 'has' : 'have'} a clash</b> on {plural(new Set(issues.map((i) => i.date)).size, 'day')}. Open a red day below, or pick the student, to see the papers.
          {dirty && ' This includes your unsaved changes.'}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tile('Exam days', days.length)}
        {tile('Papers with a date', days.reduce((n, d) => n + d.forenoon.filter(show).length + d.afternoon.filter(show).length, 0))}
        {tile('Papers without a date', undated.length, undated.length > 0 ? 'bg-warn-bg' : '')}
        {tile('Students checked', checkedStudents)}
        {tile('Students with a clash', clashStudents.length, clashStudents.length > 0 ? 'bg-bad-bg text-bad' : 'bg-ok-bg')}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-brand bg-tint" /> Regular students</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-brand bg-tint shadow-[inset_-4px_0_0_var(--color-warn)]" /> Regular and arrear students</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-warn bg-warn-bg" /> Arrear students only</span>
        <span>⇄ common to several departments</span>
        <span>R / A: regular / arrear students</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-5 rounded border border-dashed border-line" /> Practical (not written)</span>
      </div>

      <div className="overflow-x-auto rounded border border-line">
        <table className="w-full min-w-[760px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-tint text-left text-xs text-tint-fg">
              <th className="w-28 px-2 py-1.5 font-bold">Date</th>
              <th className="px-2 py-1.5 font-bold">Forenoon (regular)</th>
              <th className="px-2 py-1.5 font-bold">Afternoon (arrear)</th>
              <th className="w-20 px-2 py-1.5 text-right font-bold">Students</th>
              <th className="w-36 px-2 py-1.5 font-bold">Check</th>
            </tr>
          </thead>
          <tbody>
            {days.length === 0 && (
              <tr>
                <td colSpan={5} className="p-3 text-muted">No paper has a date yet. Generate the timetable, or set dates, to see it here.</td>
              </tr>
            )}
            {days.map((d) => {
              const dayIssues = d.issues.filter((i) => inBranch(i.studentId));
              const bad = new Set(dayIssues.flatMap((i) => i.papers.map((x) => x.key)));
              const n = new Set(dayIssues.map((i) => i.studentId)).size;
              const isOpen = open === d.date;
              return (
                <Fragment key={d.date}>
                  <tr className={`border-t border-line align-top ${n > 0 ? 'bg-bad-bg/60' : ''}`}>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <div className="font-medium">{shortDate(d.date)}</div>
                      <div className="text-xs text-muted">{dayOf(d.date)}</div>
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">{d.forenoon.filter(show).map((p) => <PaperChip key={p.key} p={p} ctx={ctx} highlight={bad.has(p.key)} />)}</div>
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">{d.afternoon.filter(show).map((p) => <PaperChip key={p.key} p={p} ctx={ctx} highlight={bad.has(p.key)} />)}</div>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{d.students}</td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : d.date)}
                        className={`w-full rounded border px-2 py-0.5 text-left text-xs font-semibold ${n > 0 ? 'border-bad bg-bad-bg text-bad' : 'border-ok bg-ok-bg text-ok'}`}
                        title="Show this day department by department"
                      >
                        {isOpen ? '▾' : '▸'} {n > 0 ? `✕ ${plural(n, 'student')}` : '✓ No clash'}
                      </button>
                      {d.doubles > 0 && <div className="mt-0.5 text-[11px] text-muted" title="Two arrear papers, forenoon and afternoon: allowed">{plural(d.doubles, 'student')} write twice</div>}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-t border-line bg-surface-2/50">
                      <td colSpan={5}>
                        <DayTree day={d} ctx={ctx} issues={dayIssues} show={show} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {undated.length > 0 && (
        <details className="rounded border border-warn bg-warn-bg px-3 py-2 text-[13px]">
          <summary className="cursor-pointer font-medium text-warn">{plural(undated.length, 'paper')} without a date</summary>
          <div className="mt-2 flex flex-wrap gap-1">{undated.map((p) => <PaperChip key={p.key} p={p} ctx={ctx} />)}</div>
        </details>
      )}

      <div className="rounded border border-line">
        <div className="border-b border-line bg-tint px-3 py-1.5 text-[12.5px] font-semibold text-tint-fg">A student's timetable</div>
        <div className="space-y-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label="Find a student by name or register number"
              placeholder="Name or register number"
              className="w-72 rounded border border-line bg-surface px-2 py-1 text-[13px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input type="checkbox" checked={onlyClashes} onChange={(e) => setOnlyClashes(e.target.checked)} /> List the students with a clash ({clashStudents.length})
            </label>
          </div>
          {(matches.length > 0 || onlyClashes) && (
            <div className="flex flex-wrap gap-1.5">
              {(onlyClashes ? clashStudents.map((id) => ctx.student.get(id)).filter((s): s is ScheduleStudent => s !== undefined) : matches).slice(0, 60).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStudentId(s.id)}
                  className={`rounded border px-2 py-0.5 text-xs ${s.id === studentId ? 'border-brand bg-tint text-tint-fg' : 'border-line bg-surface'} ${check.studentsWithIssues.has(s.id) ? 'text-bad' : ''}`}
                >
                  {s.name} · {s.registerNo}
                </button>
              ))}
              {onlyClashes && clashStudents.length === 0 && <span className="text-xs text-ok">No student has a clash.</span>}
            </div>
          )}
          {term.length >= 2 && matches.length === 0 && !onlyClashes && <p className="text-xs text-muted">No student of this cycle matches.</p>}
          {picked ? <StudentTimetable st={picked} ctx={ctx} check={check} /> : <p className="text-xs text-muted">Pick a student to see their exams day by day.</p>}
        </div>
      </div>
    </div>
  );
}
