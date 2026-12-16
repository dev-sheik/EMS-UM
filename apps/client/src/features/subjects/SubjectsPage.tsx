import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_MARK_LABELS,
  emptySubject,
  type SubjectCreateInput,
  type SubjectFields,
  type SubjectRecord,
  type SubjectsList,
  type SubjectUpdateInput,
} from '@ems/shared';
import { ActionMenu } from '../../components/ActionMenu';
import { ExportAllIcon, ExportIcon, ImportIcon, MigrateIcon, type RailAction } from '../../components/ActionRail';
import { MasterDetail } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { downloadBlob, fileSlug } from '../../lib/download';
import { errorLines, splitErrors } from '../../lib/errors';
import { subjectsApi } from './api';
import { SubjectForm } from './SubjectForm';
import { SubjectImportDialog } from './SubjectImportDialog';
import { SubjectMigrationDialog } from './SubjectMigrationDialog';
import { SubjectList } from './SubjectList';
import { askConfirm } from '../../lib/confirm';

const FIELD_KEYS = new Set([
  'semesterNo', 'partNo', 'serialNo', 'paperNo', 'code', 'aliasName', 'name', 'subjectType', 'regulation', 'category', 'prescribedHours',
  'labExperiments', 'components', 'internalMax', 'internalMin', 'externalMax', 'externalMin', 'totalMax', 'totalMin', 'externalValuationMax',
  'onlineExamMax', 'valuationMode', 'ignoreInSemester', 'lectureHours', 'tutorialHours', 'practicalHours', 'credits', 'examFee', 'arrearFee',
  'reattempt', 'outcomes', 'boardId', 'departmentId',
]);

type Selection = { type: 'subject'; id: number } | { type: 'new' };

const asFields = (r: SubjectRecord): SubjectFields => {
  const fields: Partial<SubjectRecord> = { ...r };
  delete fields.id;
  delete fields.academicYear;
  delete fields.branchId;
  delete fields.updatedAt;
  return fields as SubjectFields;
};

export default function SubjectsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('subjects', 'FULL');

  const [filter, setFilter] = useState<{ year?: number; branchId?: number; semester: number | null }>({ semester: null });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [importing, setImporting] = useState(false);
  const [migrating, setMigrating] = useState(false);

  // One call for the first view: filter choices and the subjects for the starting filter.
  const screen = useQuery({ queryKey: ['subjects', 'screen'], queryFn: subjectsApi.screen });
  const year = filter.year ?? screen.data?.academicYear;
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);
  // Only the branches Programmes & Branches lists for the year on screen (one removed from that batch is left out).
  // A year outside the batch list shows every branch.
  const yearBranches = useMemo(() => branchesOfBatch(branches, year, screen.data?.years), [branches, year, screen.data]);
  // A branch not in the year chosen gives way to the first one that is.
  const branchId = branchInBatch(yearBranches, filter.branchId ?? screen.data?.branchId);

  // Changing the year or branch is one more call; the starting filter is already loaded.
  const startsHere = screen.data !== undefined && year === screen.data.academicYear && branchId === screen.data.branchId;
  const listQuery = useQuery({
    queryKey: ['subjects', 'list', year, branchId],
    queryFn: () => subjectsApi.list(year as number, branchId as number),
    enabled: screen.data !== undefined && !startsHere && year !== undefined && branchId !== null,
  });
  const list: SubjectsList | undefined = startsHere ? screen.data : listQuery.data;
  const subjects = useMemo(() => list?.subjects ?? [], [list]);

  const boards = useMemo(() => screen.data?.boards ?? [], [screen.data]);
  const departments = useMemo(() => screen.data?.departments ?? [], [screen.data]);
  const staff = useMemo(() => screen.data?.staff ?? [], [screen.data]);

  const regulations = useMemo(() => screen.data?.regulations ?? [], [screen.data]);

  // The year filter lists the batches from Setup → Entity Setting (the year on screen is kept so it never shows blank).
  const filterYears = useMemo(() => {
    const all = new Set(screen.data?.years ?? []);
    if (year !== undefined) all.add(year);
    return [...all].sort((a, b) => b - a);
  }, [screen.data, year]);
  const branch = branches.find((b) => b.id === branchId);

  const semesterChoices = useMemo(() => {
    const top = Math.max(8, ...subjects.map((s) => s.semesterNo ?? 0));
    return Array.from({ length: top }, (_, i) => i + 1);
  }, [subjects]);

  const isNew = selection?.type === 'new';
  const record = selection?.type === 'subject' ? subjects.find((s) => s.id === selection.id) : undefined;
  const selectedId = record?.id ?? null;

  const initial = useMemo<SubjectFields | null>(() => {
    if (isNew) return { ...emptySubject(), ...list?.defaults, semesterNo: filter.semester };
    return record ? asFields(record) : null;
  }, [isNew, record, list?.defaults, filter.semester]);
  const initialKey = isNew ? `new:${year}:${branchId}` : record ? `${record.id}:${record.updatedAt}` : 'none';

  // Reload the form whenever a different subject (or a freshly saved version) arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<SubjectFields>(emptySubject);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['subjects'] });
    setSelection(id === null ? null : { type: 'subject', id });
    setErrors([]);
    setFieldErrors({});
  };

  const save = useMutation({
    mutationFn: () =>
      isNew
        ? subjectsApi.create({ ...form, academicYear: year as number, branchId: branchId as number } as SubjectCreateInput)
        : subjectsApi.update(selectedId as number, form as SubjectUpdateInput),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(true);
    },
    onError: (error) => {
      const { fields, general } = splitErrors(error, FIELD_KEYS);
      setFieldErrors(fields);
      setErrors(general);
    },
  });
  const clone = useMutation({
    mutationFn: () => subjectsApi.clone(selectedId as number),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const remove = useMutation({
    mutationFn: () => subjectsApi.remove(selectedId as number),
    onSuccess: () => afterChange(null),
    onError: (error) => setErrors(errorLines(error)),
  });
  const busy = save.isPending || clone.isPending || remove.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const reset = (next: Selection | null) => {
    setSelection(next);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const changeFilter = async (change: Partial<typeof filter>) => {
    if (!(await confirmDiscard())) return;
    setFilter({ ...filter, ...change });
    reset(null);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
  // The slim panel on the left edge. Add a feature button by adding an entry here.
  const [exporting, setExporting] = useState(false);
  const runExport = async (allBranches: boolean) => {
    if (year === undefined) return;
    setExporting(true);
    try {
      const blob = await subjectsApi.exportFile(year, allBranches ? undefined : (branchId ?? undefined));
      downloadBlob(blob, `subjects-${year}-${allBranches ? 'all-branches' : fileSlug(branch?.name ?? 'branch')}.xlsx`);
    } catch (error) {
      setErrors(errorLines(error));
    } finally {
      setExporting(false);
    }
  };
  const menuActions: RailAction[] = [
    ...(canEdit ? [{ key: 'import', label: 'Import subjects from Excel', icon: ImportIcon, onClick: () => void confirmDiscard().then((ok) => ok && setImporting(true)) }] : []),
    ...(canEdit ? [{ key: 'migrate', label: 'Migrate subjects to another year / course', icon: MigrateIcon, onClick: () => void confirmDiscard().then((ok) => ok && setMigrating(true)) }] : []),
    // Reading subjects needs only Read access, so anyone who can open the screen can export.
    ...(branchId !== null
      ? [{ key: 'export-branch', label: 'Export this branch to Excel', icon: ExportIcon, disabled: exporting, onClick: () => void runExport(false) }]
      : []),
    { key: 'export-all', label: 'Export all branches to Excel', icon: ExportAllIcon, disabled: exporting, onClick: () => void runExport(true) },
  ];

  const context = year !== undefined && branch ? `${year} · ${branch.name}` : undefined;

  let emptyText = 'Choose a subject on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Programmes & Branches first.';
  else if (yearBranches.length === 0) emptyText = `No branch is set up for ${year} yet. Add the batch's branches under Programmes & Branches first.`;
  else if (subjects.length === 0) emptyText = canEdit ? 'No subjects here yet. Use "New subject" to add the first one.' : 'No subjects here yet.';

  return (
    <MasterDetail
      storageKey="subjects"
      listTitle="Subjects"
      listCount={subjects.length}
      listActions={
        <>
          {canEdit && branchId !== null && (
            <button
              type="button"
              onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))}
              className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2"
            >
              New subject
            </button>
          )}
          <ActionMenu actions={menuActions} />
        </>
      }
      list={
        <SubjectList
          years={filterYears}
          year={year ?? new Date().getFullYear()}
          onYear={(y) => changeFilter({ year: y })}
          branches={yearBranches}
          branchId={branchId}
          onBranch={(id) => changeFilter({ branchId: id })}
          semester={filter.semester}
          onSemester={(semester) => setFilter({ ...filter, semester })}
          semesterChoices={semesterChoices}
          subjects={subjects}
          selectedId={selectedId}
          loading={screen.isLoading || listQuery.isFetching}
          onSelect={(id) => void confirmDiscard().then((ok) => ok && reset({ type: 'subject', id }))}
        />
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Dashboard"
      detailStatus={status}
      detailActions={
        canEdit && initial ? (
          <>
            {!isNew && (
              <>
                <button type="button" disabled={busy} onClick={() => clone.mutate()} className={`${btn} border-line bg-surface text-fg`} title="Copy this subject under a new code">
                  Clone
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void askConfirm(`Delete "${record?.name}"? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())}
                  className={`${btn} border-line bg-surface text-bad`}
                >
                  Delete
                </button>
              </>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => { setForm(initial); setErrors([]); setFieldErrors({}); }} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || busy} onClick={() => save.mutate()} className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : undefined
      }
    >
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
      {initial === null ? (
        <p className="p-4 text-muted">{emptyText}</p>
      ) : (
        // A read-only user sees the data but cannot change it.
        <fieldset disabled={!canEdit} className="contents">
          <SubjectForm key={initialKey} form={form} fieldErrors={fieldErrors}
            onChange={(next) => {
              // Editing a field clears the message under it.
              const changed = Object.keys(fieldErrors).filter((k) => JSON.stringify(form[k as keyof SubjectFields]) !== JSON.stringify(next[k as keyof SubjectFields]));
              if (changed.length > 0) setFieldErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => !changed.includes(k))));
              setForm(next);
              setSaved(false);
            }} context={context}
            boards={boards} departments={departments} staff={staff} regulations={regulations}
            markLabels={list?.markLabels ?? DEFAULT_MARK_LABELS} />
        </fieldset>
      )}
      <SubjectImportDialog open={importing} onClose={() => setImporting(false)} />
      <SubjectMigrationDialog
        open={migrating}
        onClose={() => setMigrating(false)}
        years={filterYears}
        branches={branches}
        defaultYear={year ?? new Date().getFullYear()}
        defaultBranchId={branchId}
      />
    </MasterDetail>
  );
}
