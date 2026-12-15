import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAdditional, rollStudentFees, type ApplicationFees, type RegistrationKind, type RollStudent, type RollSubject } from '@ems/shared';
import { errorLines } from '../../lib/errors';
import { nominalRollApi } from './api';
import { KIND_LABEL, addBlock, additionalCount, removeBlock, type RollRules } from './rules';
import { askConfirm } from '../../lib/confirm';

export type EditTool = 'student' | 'subject' | 'improvement' | 'changes';
/** A registration to set (kind) or take off (null). */
export interface RollChange {
  studentId: number;
  subjectId: number;
  kind: RegistrationKind | null;
}

interface Props {
  cycleId: number;
  students: RollStudent[];
  rules: RollRules;
  fees: ApplicationFees | undefined;
  /** The kind a newly ticked subject of the student's own semester gets: arrear in a supplementary cycle. */
  tickKind: RegistrationKind;
  tool: EditTool;
  onTool: (tool: EditTool) => void;
  selectedId: number | null;
  onSelect: (studentId: number) => void;
  onChange: (changes: RollChange[]) => void;
  /** Subjects fetched here (earlier semesters) that the roll does not list yet, so they can be shown once added. */
  onSubjects: (subjects: RollSubject[]) => void;
  unsaved: boolean;
  onChangesDeleted: () => void;
  /** Opens the Options dialog, where the registration rules are changed. */
  onOpenOptions: () => void;
}

const TOOLS: { id: EditTool; label: string; hint: string }[] = [
  { id: 'student', label: 'Edit by student', hint: 'Tick or untick the subjects of one student' },
  { id: 'subject', label: 'Edit by subject', hint: 'Tick or untick the students who write one subject' },
  { id: 'improvement', label: 'Add improvement / additional', hint: 'Add an optional subject of the student’s semester or an earlier one' },
  { id: 'changes', label: 'Delete subject changes', hint: 'Undo a subject a student took in place of another' },
];

const money = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const btn = 'rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50';
const th = 'px-2 py-1.5 text-left text-xs font-bold';
const td = 'px-2 py-1 align-middle';

function KindTag({ kind, additional }: Readonly<{ kind: RegistrationKind; additional?: boolean }>) {
  if (additional) return <span className="rounded border border-ok bg-ok-bg px-1 text-[11px] font-semibold text-ok">Improvement / additional</span>;
  if (kind === 'REGULAR') return <span className="text-[11px] text-muted">Regular</span>;
  return <span className="rounded border border-warn bg-warn-bg px-1 text-[11px] font-semibold text-warn">{KIND_LABEL[kind]}</span>;
}

/** Chooses a student by register number, with previous and next buttons to walk the roll. */
function StudentPicker({ id, students, value, onChange }: Readonly<{ id: string; students: RollStudent[]; value: number | null; onChange: (id: number) => void }>) {
  const at = students.findIndex((s) => s.studentId === value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-xs font-semibold uppercase text-muted">Register number</label>
      <select id={id} className="min-w-64 rounded border border-line bg-surface px-2 py-1" value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))}>
        {value === null && <option value="">Select</option>}
        {students.map((s) => (
          <option key={s.studentId} value={s.studentId}>{`${s.registerNo || s.admissionNo} · ${s.name}`}</option>
        ))}
      </select>
      <button type="button" className={btn} disabled={at <= 0} onClick={() => onChange(students[at - 1]!.studentId)} aria-label="Previous student">‹ Prev</button>
      <button type="button" className={btn} disabled={at === -1 || at >= students.length - 1} onClick={() => onChange(students[at + 1]!.studentId)} aria-label="Next student">Next ›</button>
    </div>
  );
}

/**
 * The Edit tools of the nominal roll: by student, by subject, improvement and additional courses, and deleting subject
 * changes. Everything but deleting a subject change is an unsaved edit of the roll on screen, saved with Save.
 */
export function RollEditPanel(p: Readonly<Props>) {
  const student = p.students.find((s) => s.studentId === p.selectedId) ?? null;
  return (
    <div className="m-3 rounded border border-line bg-surface-2 print:hidden">
      <div role="tablist" aria-label="Edit tools" className="flex flex-wrap gap-1 border-b border-line px-2 pt-2">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={p.tool === t.id}
            title={t.hint}
            onClick={() => p.onTool(t.id)}
            className={`-mb-px rounded-t border px-3 py-1.5 text-xs font-semibold ${p.tool === t.id ? 'border-line border-b-surface bg-surface text-brand' : 'border-transparent text-muted hover:text-fg'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="bg-surface p-3 text-[13px]">
        {p.rules.options.enrollMandatory && p.tool !== 'changes' && (
          <p className="mb-3 flex flex-wrap items-center gap-2 rounded border border-warn bg-warn-bg px-3 py-2 text-xs text-warn">
            <span aria-hidden>🔒</span>
            <span className="flex-1">
              <b>Regular subjects of the semester and arrears are locked</b>: “Enrol regular and arrear subjects mandatorily” is on. Optional courses and improvements can still
              be added or taken off. To swap a regular subject for a student, record a subject change.
            </span>
            <button type="button" onClick={p.onOpenOptions} className="rounded border border-warn bg-surface px-2.5 py-1 font-semibold text-warn hover:bg-warn-bg">
              Change in Options
            </button>
          </p>
        )}
        {p.tool === 'subject' ? (
          <BySubject {...p} />
        ) : (
          <>
            <StudentPicker id={`nr-tool-${p.tool}`} students={p.students} value={p.selectedId} onChange={p.onSelect} />
            {student === null ? (
              <p className="mt-3 text-muted">Choose a student, or click a name in the roll below.</p>
            ) : p.tool === 'student' ? (
              <ByStudent {...p} student={student} />
            ) : p.tool === 'improvement' ? (
              <Improvement {...p} student={student} />
            ) : (
              <Changes {...p} student={student} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** A tick box that shows a lock, and says why on hover, when a rule stops it. */
function Tick({ label, checked, block, onChange }: Readonly<{ label: string; checked: boolean; block: string | null; onChange: () => void }>) {
  return (
    <span className="inline-flex items-center gap-1" title={block ?? undefined}>
      <input type="checkbox" aria-label={label} checked={checked} disabled={block !== null} onChange={onChange} />
      {block !== null && (
        <span aria-label={block} role="img" className="text-[11px]">
          🔒
        </span>
      )}
    </span>
  );
}

/**
 * The heading tick box of a list: ticked when every row is, half-ticked when some are. Clicking it ticks every row that
 * can be ticked, or, when all are ticked already, unticks every row that can be unticked.
 */
function TickAll({ label, ticked, total, canChange, onChange }: Readonly<{ label: string; ticked: number; total: number; canChange: boolean; onChange: (on: boolean) => void }>) {
  const all = total > 0 && ticked === total;
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={all ? 'Untick all' : 'Tick all'}
      checked={all}
      ref={(el) => {
        if (el) el.indeterminate = ticked > 0 && !all;
      }}
      disabled={!canChange}
      onChange={() => onChange(!all)}
    />
  );
}

function FeeLine({ student, p }: Readonly<{ student: RollStudent; p: Props }>) {
  const fee = rollStudentFees(student, p.rules.subjectById, p.fees);
  return (
    <p className="mt-2 text-xs text-muted">
      {fee.papers} subjects · fees payable <b className="text-fg">Rs. {money(fee.total)}</b>
      {student.feeExempt ? ` (${student.feeExempt} quota: only the additional arrear fee is charged)` : fee.applicationFee > 0 ? ` (with the application fee of Rs. ${money(fee.applicationFee)})` : ''}
    </p>
  );
}

function ByStudent({ student, ...p }: Readonly<Props & { student: RollStudent }>) {
  const { rules } = p;
  // The subjects of the student's semester in paper order, then everything else they are registered for.
  const rows = [
    ...student.candidateIds.map((id) => ({ id, entry: student.subjects.find((x) => x.subjectId === id) })),
    ...student.subjects.filter((x) => !student.candidateIds.includes(x.subjectId)).map((x) => ({ id: x.subjectId, entry: x })),
  ]
    .map((r) => ({ ...r, subject: rules.subjectById.get(r.id) }))
    .filter((r): r is typeof r & { subject: RollSubject } => r.subject !== undefined);
  const fee = (subjectId: number) => rollStudentFees({ ...student, subjects: student.subjects.filter((x) => x.subjectId === subjectId) }, rules.subjectById, p.fees).lines[0]?.amount;
  const kindOf = (subject: RollSubject): RegistrationKind => (subject.subjectType === 'OPTIONAL' ? 'IMPROVEMENT' : p.tickKind);
  const ticked = rows.filter((r) => r.entry).length;

  /**
   * Ticks (or unticks) every row the rules allow, in the order listed. Each one is checked against the student as it
   * would be after the ones before it, so ticking all stops at the number of improvement / additional courses allowed.
   */
  const setAll = (on: boolean) => {
    let state = student;
    const changes: RollChange[] = [];
    for (const { id, entry, subject } of rows) {
      if ((entry !== undefined) === on) continue;
      const kind = kindOf(subject);
      if ((on ? addBlock(rules, state, id, kind) : removeBlock(rules, state, id)) !== null) continue;
      changes.push({ studentId: student.studentId, subjectId: id, kind: on ? kind : null });
      state = { ...state, subjects: on ? [...state.subjects, { subjectId: id, kind, origin: 'MANUAL' }] : state.subjects.filter((x) => x.subjectId !== id) };
    }
    if (changes.length > 0) p.onChange(changes);
  };
  const canChange = rows.some(({ id, entry, subject }) => (entry ? removeBlock(rules, student, id) : addBlock(rules, student, id, kindOf(subject))) === null);

  return (
    <>
      <table className="mt-3 w-full border-collapse [&_td]:border-t [&_td]:border-line">
        <thead>
          <tr className="bg-tint text-tint-fg">
            <th className={`${th} w-8`}>
              <TickAll label={`Tick or untick all subjects of ${student.name}`} ticked={ticked} total={rows.length} canChange={canChange} onChange={setAll} />
            </th>
            <th className={`${th} w-12`}>Sem</th>
            <th className={`${th} w-32`}>Code</th>
            <th className={th}>Subject name</th>
            <th className={`${th} w-28`}>Registered as</th>
            <th className={`${th} w-20 text-right`}>Fee</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, entry, subject }) => {
            const kind: RegistrationKind = entry?.kind ?? (subject.subjectType === 'OPTIONAL' ? 'IMPROVEMENT' : p.tickKind);
            const block = entry ? removeBlock(rules, student, id) : addBlock(rules, student, id, kind);
            return (
              <tr key={id} className={entry ? '' : 'text-muted'}>
                <td className={td}>
                  <Tick label={`${student.name}: ${subject.code}`} checked={entry !== undefined} block={block} onChange={() => p.onChange([{ studentId: student.studentId, subjectId: id, kind: entry ? null : kind }])} />
                </td>
                <td className={td}>{subject.semesterNo}</td>
                <td className={`${td} font-mono text-xs`}>{subject.code}</td>
                <td className={td}>{subject.name}</td>
                <td className={td}>
                  {entry ? <KindTag kind={entry.kind} additional={isAdditional(entry.kind, subject)} /> : subject.subjectType === 'OPTIONAL' ? <span className="text-[11px]">Optional</span> : <span className="text-[11px]">Not registered</span>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{entry ? money(fee(id) ?? 0) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <FeeLine student={student} p={p} />
    </>
  );
}

function BySubject(p: Readonly<Props>) {
  const { rules, students } = p;
  // Subjects of the students' own semester, then the arrears and improvements someone is registered for.
  const groups = useMemo(() => {
    const own = new Set(students.flatMap((s) => s.candidateIds));
    const others = new Set(students.flatMap((s) => s.subjects.map((x) => x.subjectId)).filter((id) => !own.has(id)));
    const pick = (ids: Set<number>) =>
      [...ids].map((id) => rules.subjectById.get(id)).filter((s): s is RollSubject => s !== undefined).sort((a, b) => a.semesterNo - b.semesterNo || a.code.localeCompare(b.code));
    return [
      { label: 'Subjects of the semester', subjects: pick(own) },
      { label: 'Arrears and improvements', subjects: pick(others) },
    ].filter((g) => g.subjects.length > 0);
  }, [students, rules.subjectById]);
  const [chosen, setChosen] = useState<number | null>(null);
  const subjectId = chosen ?? groups[0]?.subjects[0]?.id ?? null;
  const subject = subjectId === null ? undefined : rules.subjectById.get(subjectId);
  const writers = students.filter((s) => subjectId !== null && (s.candidateIds.includes(subjectId) || s.subjects.some((x) => x.subjectId === subjectId)));
  const kindFor = (s: RollStudent): RegistrationKind =>
    s.subjects.find((x) => x.subjectId === subjectId)?.kind ??
    (subject?.subjectType === 'OPTIONAL' ? 'IMPROVEMENT' : !s.candidateIds.includes(subjectId ?? 0) ? 'REGULAR' : p.tickKind);
  const ticked = writers.filter((s) => s.subjects.some((x) => x.subjectId === subjectId));

  const setAll = (on: boolean) => {
    if (subjectId === null) return;
    const changes: RollChange[] = [];
    for (const s of writers) {
      const has = s.subjects.some((x) => x.subjectId === subjectId);
      if (has === on) continue;
      if ((on ? addBlock(rules, s, subjectId, kindFor(s)) : removeBlock(rules, s, subjectId)) !== null) continue;
      changes.push({ studentId: s.studentId, subjectId, kind: on ? kindFor(s) : null });
    }
    p.onChange(changes);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="nr-tool-subject" className="text-xs font-semibold uppercase text-muted">Subject</label>
        <select id="nr-tool-subject" className="min-w-72 rounded border border-line bg-surface px-2 py-1" value={subjectId ?? ''} onChange={(e) => setChosen(Number(e.target.value))}>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.subjects.map((s) => (
                <option key={s.id} value={s.id}>{`${s.code} · ${s.name} (sem ${s.semesterNo}${s.subjectType === 'OPTIONAL' ? ', optional' : ''})`}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="button" className={btn} disabled={writers.length === ticked.length} onClick={() => setAll(true)}>Tick all</button>
        <button type="button" className={btn} disabled={ticked.length === 0} onClick={() => setAll(false)}>Untick all</button>
        <span className="text-xs text-muted">{ticked.length} of {writers.length} students registered</span>
      </div>
      {subject && (
        <table className="mt-3 w-full border-collapse [&_td]:border-t [&_td]:border-line">
          <thead>
            <tr className="bg-tint text-tint-fg">
              <th className={`${th} w-8`}>
                <TickAll
                  label={`Tick or untick all students for ${subject.code}`}
                  ticked={ticked.length}
                  total={writers.length}
                  canChange={writers.some((s) => (s.subjects.some((x) => x.subjectId === subject.id) ? removeBlock(rules, s, subject.id) : addBlock(rules, s, subject.id, kindFor(s))) === null)}
                  onChange={setAll}
                />
              </th>
              <th className={`${th} w-40`}>Reg. no.</th>
              <th className={th}>Student name</th>
              <th className={`${th} w-28`}>Registered as</th>
            </tr>
          </thead>
          <tbody>
            {writers.map((s) => {
              const entry = s.subjects.find((x) => x.subjectId === subject.id);
              const block = entry ? removeBlock(rules, s, subject.id) : addBlock(rules, s, subject.id, kindFor(s));
              return (
                <tr key={s.studentId} className={entry ? '' : 'text-muted'}>
                  <td className={td}>
                    <Tick label={`${s.name}: ${subject.code}`} checked={entry !== undefined} block={block} onChange={() => p.onChange([{ studentId: s.studentId, subjectId: subject.id, kind: entry ? null : kindFor(s) }])} />
                  </td>
                  <td className={`${td} font-mono text-xs`}>{s.registerNo || s.admissionNo}</td>
                  <td className={td}>{s.name}</td>
                  <td className={td}>{entry ? <KindTag kind={entry.kind} additional={isAdditional(entry.kind, subject)} /> : <span className="text-[11px]">Not registered</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

/**
 * Improvement / additional courses: the optional subjects of the student's semester and the earlier ones, one list.
 * Each one ticked counts against the number allowed a semester (Options).
 */
function Improvement({ student, ...p }: Readonly<Props & { student: RollStudent }>) {
  const { rules } = p;
  const addable = useQuery({
    queryKey: ['nominal-roll', 'addable', p.cycleId, student.studentId],
    queryFn: () => nominalRollApi.addable(p.cycleId, student.studentId),
  });
  const limit = rules.options.accPerSemester;
  const used = additionalCount(student, rules.subjectById);
  // Everything offered, plus any improvement / additional course already on the roll that is not among them.
  const offered = addable.data?.subjects ?? [];
  const onRoll = student.subjects
    .filter((x) => isAdditional(x.kind, rules.subjectById.get(x.subjectId)) && !offered.some((s) => s.id === x.subjectId))
    .map((x) => rules.subjectById.get(x.subjectId))
    .filter((s): s is RollSubject => s !== undefined);
  const list = [...offered, ...onRoll].sort((a, b) => b.semesterNo - a.semesterNo || a.code.localeCompare(b.code));
  const semesters = [...new Set(list.map((s) => s.semesterNo))];

  const row = (subject: RollSubject) => {
    const entry = student.subjects.find((x) => x.subjectId === subject.id);
    const taken = entry !== undefined && !isAdditional(entry.kind, subject);
    const block = taken ? `Already registered as ${KIND_LABEL[entry.kind].toLowerCase()}` : entry ? removeBlock(rules, student, subject.id) : addBlock(rules, student, subject.id, 'IMPROVEMENT');
    return (
      <tr key={subject.id} className={entry ? '' : 'text-muted'}>
        <td className={td}>
          <Tick
            label={`${student.name}: ${subject.code}`}
            checked={entry !== undefined}
            block={block}
            onChange={() => {
              if (!entry) p.onSubjects([subject]);
              p.onChange([{ studentId: student.studentId, subjectId: subject.id, kind: entry ? null : 'IMPROVEMENT' }]);
            }}
          />
        </td>
        <td className={td}>{subject.semesterNo}</td>
        <td className={`${td} font-mono text-xs`}>{subject.code}</td>
        <td className={td}>{subject.name}</td>
        <td className={td}>{entry ? <KindTag kind={entry.kind} additional={isAdditional(entry.kind, subject)} /> : null}</td>
      </tr>
    );
  };

  return (
    <>
      <h3 className="mt-3 text-xs font-bold uppercase text-muted">
        Improvement / additional courses: optional subjects up to semester {student.semesterNo}
        <span className="ml-2 font-normal normal-case">{limit === null ? `${used} added (no limit)` : `${used} of ${limit} allowed`}</span>
      </h3>
      {addable.isLoading ? (
        <p className="mt-1 text-muted">Loading…</p>
      ) : addable.isError ? (
        <p className="mt-1 text-bad">Could not load the optional subjects.</p>
      ) : list.length === 0 ? (
        <p className="mt-1 text-muted">No optional subjects are offered up to this student’s semester. Add them under Setup → Subjects with Subject type Optional.</p>
      ) : (
        <table className="mt-1 w-full border-collapse [&_td]:border-t [&_td]:border-line">
          <thead>
            <tr className="bg-tint text-tint-fg">
              <th className={`${th} w-8`} />
              <th className={`${th} w-12`}>Sem</th>
              <th className={`${th} w-32`}>Code</th>
              <th className={th}>Name</th>
              <th className={`${th} w-44`}>Registered as</th>
            </tr>
          </thead>
          {semesters.map((sem) => (
            <tbody key={sem}>{list.filter((s) => s.semesterNo === sem).map(row)}</tbody>
          ))}
        </table>
      )}
      <FeeLine student={student} p={p} />
    </>
  );
}

function Changes({ student, ...p }: Readonly<Props & { student: RollStudent }>) {
  const queryClient = useQueryClient();
  const changes = useQuery({
    queryKey: ['nominal-roll', 'changes', p.cycleId, student.studentId],
    queryFn: () => nominalRollApi.changes(p.cycleId, student.studentId),
  });
  const [ticked, setTicked] = useState<number[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const rows = changes.data ?? [];
  const live = ticked.filter((id) => rows.some((c) => c.id === id));
  const remove = useMutation({
    mutationFn: () => nominalRollApi.cancelChanges(live),
    onSuccess: () => {
      setTicked([]);
      setErrors([]);
      void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
      p.onChangesDeleted();
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  return (
    <>
      <p className="mt-2 text-xs text-muted">
        Subjects this student takes in place of the ones they were due to take, recorded under Exam Preparation → Student Subject Changes. Deleting a change puts the
        original subject back on the saved roll at once.
      </p>
      {changes.isLoading ? (
        <p className="mt-2 text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-muted">This student has no subject changes in this exam.</p>
      ) : (
        <table className="mt-2 w-full border-collapse [&_td]:border-t [&_td]:border-line">
          <thead>
            <tr className="bg-tint text-tint-fg">
              <th className={`${th} w-8`}>
                <input type="checkbox" aria-label="Tick every change" checked={live.length === rows.length} onChange={(e) => setTicked(e.target.checked ? rows.map((c) => c.id) : [])} />
              </th>
              <th className={`${th} w-12`}>Sem</th>
              <th className={th}>Actual</th>
              <th className={th}>Changed</th>
              <th className={th}>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className={td}>
                  <input type="checkbox" aria-label={`Change ${c.actual.code} to ${c.changed.code}`} checked={live.includes(c.id)} onChange={(e) => setTicked(e.target.checked ? [...live, c.id] : live.filter((x) => x !== c.id))} />
                </td>
                <td className={td}>{c.semesterNo}</td>
                <td className={td}><span className="font-mono text-xs">{c.actual.code}</span> {c.actual.name}</td>
                <td className={td}><span className="font-mono text-xs">{c.changed.code}</span> {c.changed.name}</td>
                <td className={`${td} text-muted`}>{c.remarks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded border border-bad bg-surface px-2.5 py-1 text-xs font-semibold text-bad hover:bg-bad-bg disabled:opacity-50"
          disabled={live.length === 0 || p.unsaved || remove.isPending}
          onClick={() => void askConfirm(`Delete ${live.length} subject change${live.length === 1 ? '' : 's'}? The student goes back to the original subject${live.length === 1 ? '' : 's'}.`, { danger: true }).then((ok) => ok && remove.mutate())}
        >
          {remove.isPending ? 'Deleting…' : 'Delete ticked changes'}
        </button>
        {p.unsaved && <span className="text-xs text-warn">Save or reload the roll first: deleting a change updates the saved roll.</span>}
      </div>
      {errors.length > 0 && <p role="alert" className="mt-2 text-xs text-bad">{errors.join(' ')}</p>}
    </>
  );
}
