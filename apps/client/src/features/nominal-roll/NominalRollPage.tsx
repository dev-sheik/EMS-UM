import { Fragment, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FEE_NAME,
  isAdditional,
  rollStudentFees,
  type ApplicationFees,
  type CycleOption,
  type NominalRollData,
  type NominalRollFilter,
  type NominalRollOptions,
  type RegistrationKind,
  type RollStudent,
  type RollSubject,
} from '@ems/shared';
import { StatusBadge } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { errorLines } from '../../lib/errors';
import { nominalRollApi } from './api';
import { OptionsDialog } from './OptionsDialog';
import { RollEditPanel, type EditTool, type RollChange } from './RollEditPanel';
import { RollPrintSheet } from './RollPrintSheet';
import { KIND_LABEL, addBlock, isOwnSubject, removeBlock, type RollRules } from './rules';
import { askConfirm } from '../../lib/confirm';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
type Term = CycleOption['term'];
type Semester = CycleOption['semester'];
/** What the person picks; the exam cycle is the one held in that year, semester and term. */
interface Choice {
  year?: number;
  semester?: Semester;
  term?: Term;
  batchYear?: number;
  branchId?: number;
}
const NO_OPTIONS: NominalRollOptions = { accPerSemester: null, enrollMandatory: false };
const money = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

const headBtn = 'rounded border border-white/60 bg-surface px-2.5 py-0.5 text-xs font-bold text-brand hover:bg-surface-2 disabled:opacity-50';

const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * Nominal roll: for an exam cycle, batch and programme / branch, which subjects each student registers for.
 * "Auto" builds the roll (nothing is stored until Save); a saved roll is loaded when the filters are chosen. "Edit" opens
 * the tools to change it by student or by subject, add improvement and additional courses, and delete subject changes.
 */
export default function NominalRollPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('nominal-roll', 'FULL');

  const [choice, setChoice] = useState<Choice>({});
  const [editing, setEditing] = useState(false);
  const [tool, setTool] = useState<EditTool>('student');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState<NominalRollData | null>(null);
  const [edits, setEdits] = useState<RollStudent[] | null>(null);
  /** Subjects added from the edit tools (earlier semesters) that the loaded roll does not list. */
  const [added, setAdded] = useState<RollSubject[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [printing, setPrinting] = useState(false);

  // One call for the first view: the filter choices and the saved roll for the starting filter.
  const screen = useQuery({ queryKey: ['nominal-roll', 'screen'], queryFn: nominalRollApi.screen });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);

  // The screen opens on the current exam cycle; the year, semester and term then pick the cycle.
  const startCycle = cycles.find((c) => c.id === screen.data?.filter.cycleId);
  const programmeYears = useMemo(() => screen.data?.academicYears ?? [], [screen.data]);
  const year = choice.year ?? startCycle?.year ?? null;
  const semester: Semester = choice.semester ?? startCycle?.semester ?? 'ODD';
  const term: Term = choice.term ?? startCycle?.term ?? 'END_SEMESTER';
  // Exam-held and batch choices are the academic years created under Programmes & Branches (plus the one in use).
  const withCurrent = (list: number[], current: number | null | undefined) =>
    current != null && !list.includes(current) ? [current, ...list].sort((a, b) => b - a) : list;
  const examYears = withCurrent(programmeYears, year);
  const pickedCycle = cycles.find((c) => c.year === year && c.semester === semester && c.term === term);

  const filter: NominalRollFilter = {
    cycleId: pickedCycle?.id ?? null,
    branchId: choice.branchId ?? screen.data?.filter.branchId ?? null,
    batchYear: choice.batchYear ?? null,
  };
  const startFilter = screen.data?.filter;
  const startsHere =
    screen.data !== undefined &&
    filter.cycleId === startFilter?.cycleId &&
    filter.branchId === startFilter?.branchId &&
    (filter.batchYear === null || filter.batchYear === startFilter?.batchYear);

  // Changing the cycle, batch or branch is one more call; the starting filter is already loaded.
  const loaded = useQuery({
    queryKey: ['nominal-roll', 'load', filter.cycleId, filter.batchYear, filter.branchId],
    queryFn: () => nominalRollApi.load(filter),
    enabled: screen.data !== undefined && !startsHere,
  });
  const stored: NominalRollData | undefined = startsHere ? screen.data : loaded.data;

  // What is on screen: a freshly generated roll when there is one, otherwise the stored roll.
  const base = draft ?? stored;
  const baseKey = base ? `${base.filter.cycleId}:${base.filter.batchYear}:${base.filter.branchId}:${base.saved}:${draft ? 'draft' : 'stored'}:${base.students.length}:${base.version ?? ''}` : 'none';
  const [loadedKey, setLoadedKey] = useState('');
  if (loadedKey !== baseKey) {
    setLoadedKey(baseKey);
    setEdits(null);
    setAdded([]);
  }
  const students = useMemo(() => edits ?? base?.students ?? [], [edits, base]);
  const batchOptions = withCurrent(programmeYears, filter.batchYear ?? base?.filter.batchYear);
  // The majors Programmes & Branches lists for the batch on screen. One already on screen that is not in it stays, marked.
  const shownBatch = filter.batchYear ?? base?.filter.batchYear ?? null;
  const majorOptions = useMemo(() => {
    const inBatch = branchesOfBatch(branches, shownBatch, programmeYears);
    const current = branches.find((b) => b.id === filter.branchId);
    return current && !inBatch.includes(current) ? [...inBatch, current] : inBatch;
  }, [branches, shownBatch, programmeYears, filter.branchId]);
  const outOfBatch = (id: number) => !branchesOfBatch(branches, shownBatch, programmeYears).some((b) => b.id === id);

  const subjectById = useMemo(() => new Map([...(base?.subjects ?? []), ...added].map((s) => [s.id, s])), [base, added]);
  const cycle = pickedCycle;
  const tickKind: RegistrationKind = cycle?.term === 'SUPPLEMENTARY' ? 'ARREAR' : 'REGULAR';
  const options = base?.options ?? stored?.options ?? NO_OPTIONS;
  const rules: RollRules = useMemo(() => ({ options, term, subjectById }), [options, term, subjectById]);
  const fees: ApplicationFees | undefined = base?.fees;
  // The paper columns hold the subjects of the semester every student writes; optional courses go in "Additional".
  const ownIds = (s: RollStudent) => s.candidateIds.filter((id) => isOwnSubject(s, subjectById.get(id)));
  const paperColumns = Math.max(0, ...students.map((s) => ownIds(s).length));
  const registrations = students.reduce((n, s) => n + s.subjects.length, 0);
  const repeats = students.reduce((n, st) => n + st.subjects.filter((x) => x.kind !== 'REGULAR').length, 0);
  const studentFees = useMemo(() => new Map(students.map((s) => [s.studentId, rollStudentFees(s, subjectById, fees)])), [students, subjectById, fees]);
  const feeTotal = [...studentFees.values()].reduce((n, f) => n + f.total, 0);
  const missingFees = [...new Set([...studentFees.values()].flatMap((f) => f.missing))];
  const noSubjectFee = [...new Set([...studentFees.values()].flatMap((f) => f.noSubjectFee))].sort();

  const unsaved = base !== undefined && (base.saved === false || edits !== null);
  const status = unsaved ? 'EDITING' : saved ? 'SAVED' : '';

  /** Sets or takes off registrations on the roll on screen (unsaved until Save). */
  const applyChanges = (changes: RollChange[]) => {
    if (changes.length === 0) return;
    setSaved(false);
    setEdits(
      students.map((s) => {
        const mine = changes.filter((c) => c.studentId === s.studentId);
        if (mine.length === 0) return s;
        let subjects = s.subjects;
        for (const c of mine) {
          subjects = subjects.filter((x) => x.subjectId !== c.subjectId);
          if (c.kind !== null) subjects = [...subjects, { subjectId: c.subjectId, kind: c.kind, origin: 'MANUAL' as const }];
        }
        return { ...s, subjects };
      }),
    );
  };
  const toggle = (s: RollStudent, subjectId: number, kind: RegistrationKind) => {
    const has = s.subjects.some((x) => x.subjectId === subjectId);
    if ((has ? removeBlock(rules, s, subjectId) : addBlock(rules, s, subjectId, kind)) !== null) return;
    applyChanges([{ studentId: s.studentId, subjectId, kind: has ? null : kind }]);
  };
  const rememberSubjects = (subjects: RollSubject[]) => setAdded((list) => [...list, ...subjects.filter((s) => !subjectById.has(s.id))]);

  const auto = useMutation({
    // Use what is actually on screen (the server fills in the batch when none has been chosen yet).
    mutationFn: () => nominalRollApi.auto(base?.filter ?? filter),
    onSuccess: (data) => {
      setDraft(data);
      setEditing(true);
      setChoice((c) => ({ ...c, batchYear: data.filter.batchYear ?? undefined }));
      setErrors([]);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const save = useMutation({
    mutationFn: () =>
      nominalRollApi.save({
        cycleId: base?.filter.cycleId as number,
        batchYear: base?.filter.batchYear as number,
        branchId: base?.filter.branchId as number,
        version: base?.version ?? null,
        students: students.map((s) => ({ studentId: s.studentId, semesterNo: s.semesterNo, subjects: s.subjects })),
      }),
    onSuccess: () => {
      setDraft(null);
      setEdits(null);
      setErrors([]);
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: (format: 'grid' | 'list') => nominalRollApi.exportFile(base?.filter ?? filter, format),
    onSuccess: (blob, format) => saveBlob(blob, `nominal-roll-${base?.filter.batchYear ?? ''}${format === 'list' ? '-fees' : ''}.xlsx`),
    onError: () => setErrors(['Could not export the roll. Save it first, then try again.']),
  });

  // Printing: load the heading and photos, show the printed roll, then open the print dialog.
  const printData = useQuery({
    queryKey: ['nominal-roll', 'print', base?.filter.batchYear, base?.filter.branchId],
    queryFn: () => nominalRollApi.print(base?.filter ?? filter),
    enabled: printing && base !== undefined,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (!printing || !printData.data) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done, { once: true });
    const timer = setTimeout(() => window.print(), 120);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printing, printData.data]);
  useEffect(() => {
    if (printing && printData.isError) {
      setPrinting(false);
      setErrors(['Could not prepare the roll for printing. Try again.']);
    }
  }, [printing, printData.isError]);

  const busy = auto.isPending || save.isPending || download.isPending;
  const canExport = base?.exists === true && base.saved && !unsaved;

  const confirmDiscard = async () => !unsaved || (await askConfirm('Discard your unsaved changes?'));
  const change = async (next: Choice) => {
    if (!(await confirmDiscard())) return;
    // A different exam, batch or branch starts from the stored roll. Changing only the major keeps the selected batch;
    // changing the exam lets the batch be picked again unless given.
    const keepBatch = next.batchYear === undefined && next.branchId !== undefined && base?.filter.batchYear != null;
    setChoice({
      ...choice,
      ...next,
      ...(next.batchYear === undefined ? { batchYear: keepBatch ? (base?.filter.batchYear as number) : undefined } : {}),
    });
    setDraft(null);
    setEdits(null);
    setEditing(false);
    setSelectedId(null);
    setErrors([]);
    setSaved(false);
  };
  /** Load: drop anything not saved and show the stored roll again. */
  const reload = async () => {
    if (!(await confirmDiscard())) return;
    setDraft(null);
    setEdits(null);
    setErrors([]);
    setSaved(false);
    void queryClient.invalidateQueries({ queryKey: ['nominal-roll'] });
  };
  const selectStudent = (id: number) => {
    setSelectedId(id);
    if (tool === 'subject') setTool('student');
  };

  let emptyText = '';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (cycles.length > 0 && pickedCycle === undefined) emptyText = `No ${SEMESTER[semester].toLowerCase()} ${TERM[term].toLowerCase()} exam has been set up for ${year ?? 'this year'}. Add it under Setup → Exam Settings first.`;
  else if (cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Setup → Programmes & Branches first.';
  else if ((base?.batches.length ?? 0) === 0) emptyText = 'There are no students in this programme / branch yet.';
  else if (students.length === 0) {
    emptyText = canEdit
      ? 'No nominal roll has been saved for this cycle, batch and branch yet. Click Auto to build it.'
      : 'No nominal roll has been saved for this cycle, batch and branch yet.';
  }

  const chip = (s: RollStudent, x: RollStudent['subjects'][number]) => {
    const subject = subjectById.get(x.subjectId);
    const additional = isAdditional(x.kind, subject);
    const block = removeBlock(rules, s, x.subjectId);
    return (
      <label
        key={x.subjectId}
        className={`mr-1.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs ${additional ? 'border-ok bg-ok-bg text-ok' : 'border-line bg-surface-2'}`}
        title={`${subject?.name ?? ''} · semester ${subject?.semesterNo ?? '?'} · ${additional ? 'improvement / additional course' : KIND_LABEL[x.kind]}${block ? ` · ${block}` : ''}`}
      >
        <input type="checkbox" aria-label={`${s.name}: ${subject?.code ?? x.subjectId}`} checked disabled={block !== null} onChange={() => toggle(s, x.subjectId, x.kind)} />
        {subject && subject.semesterNo !== s.semesterNo && <span className="font-semibold">S{subject.semesterNo}</span>}
        <span className="font-mono">{subject?.code ?? x.subjectId}</span>
      </label>
    );
  };

  return (
    <>
      <section aria-label="Nominal roll" className={`flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full print:max-h-none print:border-0 ${printing ? 'print:hidden' : ''}`}>
        <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
          <span>» Nominal roll processing</span>
          <span className="flex-1" />
          {status && <StatusBadge>{status}</StatusBadge>}
          <span className="flex flex-wrap gap-1.5 normal-case tracking-normal print:hidden">
            {canEdit && (
              <button type="button" disabled={busy || pickedCycle === undefined || base?.filter.batchYear == null} onClick={() => void confirmDiscard().then((ok) => ok && auto.mutate())} className={headBtn} title="Build the roll: the batch's regular subjects of the semester, keeping the arrears, improvements and courses added by hand. Nothing is saved until you click Save.">
                {auto.isPending ? 'Working…' : 'Auto'}
              </button>
            )}
            {canEdit && (
              <button type="button" disabled={busy || students.length === 0} onClick={() => setEditing(!editing)} aria-pressed={editing} className={`${headBtn} ${editing ? 'ring-2 ring-accent' : ''}`} title="Open the tools to change the roll by student or by subject, add improvement and additional courses, and delete subject changes">
                Edit
              </button>
            )}
            {canEdit && (
              <button type="button" disabled={!unsaved || busy} onClick={() => save.mutate()} className={headBtn} title="Save the roll">
                {save.isPending ? 'Saving…' : 'Save'}
              </button>
            )}
            <button type="button" disabled={busy || pickedCycle === undefined || base === undefined} onClick={reload} className={headBtn} title="Show the saved roll for these choices (unsaved changes are dropped)">
              Load
            </button>
            <button type="button" disabled={!canExport || busy} onClick={() => download.mutate('grid')} className={headBtn} title={canExport ? 'Excel: one row per student with the papers in columns, the number of subjects and the fees' : 'Save the roll first to export it'}>
              Export #1
            </button>
            <button type="button" disabled={!canExport || busy} onClick={() => download.mutate('list')} className={headBtn} title={canExport ? 'Excel: the nominal roll list, a line per semester with the subjects, total subjects and fees payable' : 'Save the roll first to export it'}>
              Export #2
            </button>
            <button type="button" disabled={students.length === 0 || printing} onClick={() => setPrinting(true)} className={headBtn} title="Print the roll with the students' photos, or save it as a PDF from the print dialog">
              {printing ? 'Preparing…' : 'Print'}
            </button>
            <button type="button" onClick={() => setOptionsOpen(true)} className={headBtn} title="Registration rules: improvement / additional courses allowed and mandatory enrolment">
              Options
            </button>
          </span>
        </div>

        <div className="min-h-0 pb-2 lg:overflow-y-auto print:overflow-visible">
          <div className="space-y-2.5 border-b border-line bg-surface-2 px-3.5 py-3 text-[13px] print:hidden">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex items-center gap-2">
                <label htmlFor="nr-year" className="text-xs font-semibold uppercase text-muted">For the exam held</label>
                <select id="nr-year" className="rounded border border-line bg-surface px-2 py-1" value={year ?? ''} onChange={(e) => change({ year: Number(e.target.value) })}>
                  {examYears.length === 0 && <option value="">No academic years yet</option>}
                  {examYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <fieldset className="flex items-center gap-3">
                <legend className="sr-only">Semester</legend>
                <span className="text-xs font-semibold uppercase text-muted" aria-hidden>Semester</span>
                {(['ODD', 'EVEN'] as const).map((v) => (
                  <label key={v} className="inline-flex items-center gap-1.5 font-semibold">
                    <input type="checkbox" checked={semester === v} onChange={() => semester !== v && change({ semester: v })} />
                    {v === 'ODD' ? 'Odd Semester' : 'Even Semester'}
                  </label>
                ))}
              </fieldset>
              <fieldset className="flex items-center gap-3">
                <legend className="sr-only">Term</legend>
                <span className="text-xs font-semibold uppercase text-muted" aria-hidden>Term</span>
                {(['END_SEMESTER', 'SUPPLEMENTARY'] as const).map((v) => (
                  <label key={v} className="inline-flex items-center gap-1.5 font-semibold">
                    <input type="checkbox" checked={term === v} onChange={() => term !== v && change({ term: v })} />
                    {v === 'END_SEMESTER' ? 'End Semester' : 'Supplementary'}
                  </label>
                ))}
              </fieldset>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex items-center gap-2">
                <label htmlFor="nr-batch" className="text-xs font-semibold uppercase text-muted">Batch</label>
                <select id="nr-batch" className="rounded border border-line bg-surface px-2 py-1" value={filter.batchYear ?? base?.filter.batchYear ?? ''} onChange={(e) => {
                  // A major that is not in the new batch gives way to the batch's first.
                  const batchYear = Number(e.target.value);
                  const keep = branchInBatch(branchesOfBatch(branches, batchYear, programmeYears), filter.branchId);
                  void change({ batchYear, ...(keep !== null && keep !== filter.branchId ? { branchId: keep } : {}) });
                }}>
                  {batchOptions.length === 0 && <option value="">No academic years yet</option>}
                  {batchOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <label htmlFor="nr-branch" className="text-xs font-semibold uppercase text-muted">Major</label>
                <select id="nr-branch" className="min-w-0 max-w-md flex-1 rounded border border-line bg-surface px-2 py-1" value={filter.branchId ?? ''} onChange={(e) => change({ branchId: Number(e.target.value) })}>
                  {majorOptions.length === 0 && <option value="">No branches yet</option>}
                  {majorOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.path ? `${b.name} (${b.path})` : b.name}
                      {outOfBatch(b.id) ? ' (not in this batch)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {errors.length > 0 && (
            <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
              <b>That could not be done.</b>
              <ul className="mt-1 list-disc pl-5">
                {errors.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          {editing && canEdit && students.length > 0 && pickedCycle && (
            <RollEditPanel
              cycleId={pickedCycle.id}
              students={students}
              rules={rules}
              fees={fees}
              tickKind={tickKind}
              tool={tool}
              onTool={setTool}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={applyChanges}
              onSubjects={rememberSubjects}
              unsaved={unsaved}
              onOpenOptions={() => setOptionsOpen(true)}
            />
          )}

          {students.length === 0 ? (
            <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
          ) : (
            <fieldset disabled={!canEdit || !editing} className="contents">
              <p className="px-3.5 pt-3 text-[12.5px] text-muted">
                {students.length} students · {registrations} registrations
                {repeats > 0 ? ` (${repeats} arrear or improvement)` : ''} · fees payable Rs. {money(feeTotal)}
                {base && !base.exists && base.saved === false ? ' · not saved yet' : ''}
                {cycle?.term === 'SUPPLEMENTARY' ? ' · ticks in a supplementary cycle are arrears' : ''}
                {editing ? ' · click a name to edit that student' : ''}
              </p>
              {missingFees.length > 0 && (
                <p className="px-3.5 pt-1 text-[12.5px] text-warn">
                  {missingFees.map((k) => FEE_NAME[k]).join(', ')} {missingFees.length === 1 ? 'is' : 'are'} not set under Setup → Programmes & Branches: counted as zero.
                </p>
              )}
              {noSubjectFee.length > 0 && (
                <p className="px-3.5 pt-1 text-[12.5px] text-warn">
                  The exam or arrear fee is not set under Setup → Subjects for {noSubjectFee.join(', ')}: counted as zero.
                </p>
              )}
              <div className="overflow-x-auto px-3.5 py-3">
                <table className="w-full border-collapse text-[13px] [&_td]:border [&_td]:border-line [&_th]:border [&_th]:border-line [&_thead]:bg-surface-2">
                  <thead>
                    <tr className="text-left text-xs text-fg">
                      <th className="px-2 py-1.5 font-bold">S.No</th>
                      <th className="px-2 py-1.5 font-bold">Reg. no.</th>
                      <th className="px-2 py-1.5 font-bold">Student name</th>
                      <th className="px-2 py-1.5 font-bold">Sem</th>
                      {Array.from({ length: paperColumns }, (_, i) => (
                        <th key={i} className="px-2 py-1.5 font-bold">Paper {i + 1}</th>
                      ))}
                      <th className="px-2 py-1.5 font-bold">Improvement / additional</th>
                      <th className="px-2 py-1.5 text-right font-bold">Subjects</th>
                      <th className="px-2 py-1.5 text-right font-bold">Fees</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s, i) => {
                      const own = ownIds(s);
                      const extras = s.subjects.filter((x) => !own.includes(x.subjectId));
                      // Improvement / additional courses (and any other subject added on top) share one column.
                      const additional = extras.filter((x) => x.kind !== 'ARREAR');
                      // Arrears go on lines of their own under the student, one per semester.
                      const repeatLines: { kind: RegistrationKind; sem: number; items: typeof extras }[] = [];
                      for (const kind of ['ARREAR'] as const) {
                        const ofKind = extras.filter((x) => x.kind === kind);
                        for (const sem of [...new Set(ofKind.map((x) => subjectById.get(x.subjectId)?.semesterNo ?? 0))].sort((p, q) => p - q)) {
                          const inSem = ofKind.filter((x) => (subjectById.get(x.subjectId)?.semesterNo ?? 0) === sem);
                          const per = Math.max(1, paperColumns);
                          for (let at = 0; at < inSem.length; at += per) repeatLines.push({ kind, sem, items: inSem.slice(at, at + per) });
                        }
                      }
                      const fee = studentFees.get(s.studentId);
                      const selected = editing && s.studentId === selectedId;
                      return (
                        <Fragment key={s.studentId}>
                          <tr className={selected ? 'bg-accent/10' : ''}>
                            <td className="px-2 py-1.5">{i + 1}</td>
                            <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo || s.admissionNo}</td>
                            <td className="px-2 py-1.5">
                              {editing ? (
                                <button type="button" className="text-left text-brand underline-offset-2 hover:underline" onClick={() => selectStudent(s.studentId)}>
                                  {s.name}
                                </button>
                              ) : (
                                s.name
                              )}
                            </td>
                            <td className="px-2 py-1.5">{s.semesterNo}</td>
                            {Array.from({ length: paperColumns }, (_, col) => {
                              const subjectId = own[col];
                              const subject = subjectId === undefined ? undefined : subjectById.get(subjectId);
                              if (!subject) return <td key={col} className="px-2 py-1.5" />;
                              const entry = s.subjects.find((x) => x.subjectId === subject.id);
                              const block = entry ? removeBlock(rules, s, subject.id) : addBlock(rules, s, subject.id, tickKind);
                              return (
                                <td key={col} className="px-2 py-1.5">
                                  <label className="inline-flex items-center gap-1.5" title={`${subject.name}${block ? ` · ${block}` : ''}`}>
                                    <input type="checkbox" aria-label={`${s.name}: ${subject.code}`} checked={entry !== undefined} disabled={block !== null} onChange={() => toggle(s, subject.id, tickKind)} />
                                    <span className="font-mono text-xs">{subject.code}</span>
                                    {entry && entry.kind !== 'REGULAR' && <span className="rounded border border-warn bg-warn-bg px-1 text-[11px] font-semibold text-warn">{KIND_LABEL[entry.kind]}</span>}
                                  </label>
                                </td>
                              );
                            })}
                            <td className="px-2 py-1.5">{additional.map((x) => chip(s, x))}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{fee?.papers ?? s.subjects.length}</td>
                            <td
                              className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap"
                              title={fee ? [...fee.lines.map((l) => `Semester ${l.semesterNo}: ${l.papers.length} papers, Rs. ${money(l.amount)}`), `Application fee: Rs. ${money(fee.applicationFee)}`].join('\n') : undefined}
                            >
                              {money(fee?.total ?? 0)}
                              {s.feeExempt && <span className="block text-[11px] text-muted">({s.feeExempt})</span>}
                            </td>
                          </tr>
                          {repeatLines.map((line, n) => (
                            <tr key={`${line.kind}-${line.sem}-${n}`} className={line.kind === 'ARREAR' ? 'bg-warn-bg/40' : 'bg-tint/40'}>
                              <td className="px-2 py-1.5" />
                              <td className="px-2 py-1.5" />
                              <td className={`px-2 py-1.5 text-xs font-semibold ${line.kind === 'ARREAR' ? 'text-warn' : 'text-tint-fg'}`}>
                                {n === 0 || repeatLines[n - 1]?.kind !== line.kind ? KIND_LABEL[line.kind] : ''}
                              </td>
                              <td className={`px-2 py-1.5 font-semibold ${line.kind === 'ARREAR' ? 'text-warn' : 'text-tint-fg'}`}>{line.sem}</td>
                              {Array.from({ length: paperColumns }, (_, col) => {
                                const x = line.items[col];
                                const subject = x === undefined ? undefined : subjectById.get(x.subjectId);
                                if (!x || !subject) return <td key={col} className="px-2 py-1.5" />;
                                const block = removeBlock(rules, s, subject.id);
                                return (
                                  <td key={col} className="px-2 py-1.5">
                                    <label className="inline-flex items-center gap-1.5" title={`${subject.name} · semester ${subject.semesterNo} · ${KIND_LABEL[x.kind]}${block ? ` · ${block}` : ''}`}>
                                      <input type="checkbox" aria-label={`${s.name}: ${KIND_LABEL[x.kind].toLowerCase()} ${subject.code}`} checked disabled={block !== null} onChange={() => toggle(s, subject.id, x.kind)} />
                                      <span className="font-mono text-xs">{subject.code}</span>
                                    </label>
                                  </td>
                                );
                              })}
                              <td className="px-2 py-1.5" />
                              <td className="px-2 py-1.5" />
                              <td className="px-2 py-1.5" />
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </fieldset>
          )}
        </div>
      </section>

      {printing && printData.data && pickedCycle && base?.filter.batchYear != null && (
        <div className="hidden print:block">
          <RollPrintSheet print={printData.data} cycle={pickedCycle} batchYear={base.filter.batchYear} students={students} subjectById={subjectById} fees={fees} />
        </div>
      )}

      {optionsOpen && <OptionsDialog options={options} canEdit={canEdit} onClose={() => setOptionsOpen(false)} />}
    </>
  );
}
