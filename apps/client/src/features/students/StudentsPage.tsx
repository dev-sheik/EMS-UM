import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { emptyStudent, type LookupOption, type StudentCreateInput, type StudentDetail, type StudentFields, type StudentsList, type StudentsScreen, type StudentUpdateInput } from '@ems/shared';
import { ActionMenu } from '../../components/ActionMenu';
import { ExportAllIcon, ExportIcon, ImportIcon, NumberIcon, type RailAction } from '../../components/ActionRail';
import { MasterDetail } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { downloadBlob, fileSlug } from '../../lib/download';
import { errorLines, splitErrors } from '../../lib/errors';
import { studentsApi } from './api';
import { RegisterNumberDialog } from './RegisterNumberDialog';
import { StudentForm } from './StudentForm';
import { StudentImportDialog } from './StudentImportDialog';
import { StudentPhoto } from './StudentPhoto';
import { StudentList } from './StudentList';
import { askConfirm } from '../../lib/confirm';

const FIELD_KEYS = new Set(Object.keys(emptyStudent()));

type Selection = { type: 'student'; id: number } | { type: 'new' };

const asFields = (d: StudentDetail): StudentFields => {
  const fields: Partial<StudentDetail> = { ...d };
  delete fields.id;
  delete fields.academicYear;
  delete fields.branchId;
  delete fields.sensitiveHidden;
  delete fields.photoUpdatedAt;
  delete fields.updatedAt;
  return fields as StudentFields;
};

export default function StudentsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('students', 'FULL');

  const [filter, setFilter] = useState<{ year?: number; branchId?: number }>({});
  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [numbering, setNumbering] = useState(false);
  // A photo picked for a student that is not saved yet; it is uploaded right after the first save.
  const [pendingPhoto, setPendingPhoto] = useState<Blob | null>(null);
  const [saved, setSaved] = useState(false);

  // One call for the first view: filter choices, the students and the first student's detail.
  const screen = useQuery({
    queryKey: ['students', 'screen'],
    queryFn: async () => {
      const data = await studentsApi.screen();
      if (data.selected) queryClient.setQueryData(['students', 'detail', data.selected.id], data.selected);
      return data;
    },
  });
  const year = filter.year ?? screen.data?.academicYear;
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);
  // Only the branches Programmes & Branches lists for the batch on screen; a branch not in it gives way to the first that is.
  const yearBranches = useMemo(() => branchesOfBatch(branches, year), [branches, year]);
  const branchId = branchInBatch(yearBranches, filter.branchId ?? screen.data?.branchId);

  // Changing the year or branch is one more call; the starting filter is already loaded.
  const startsHere = screen.data !== undefined && year === screen.data.academicYear && branchId === screen.data.branchId;
  const listQuery = useQuery({
    queryKey: ['students', 'list', year, branchId],
    queryFn: async () => {
      const data = await studentsApi.list(year as number, branchId as number);
      if (data.selected) queryClient.setQueryData(['students', 'detail', data.selected.id], data.selected);
      return data;
    },
    enabled: screen.data !== undefined && !startsHere && year !== undefined && branchId !== null,
  });
  const list: StudentsList | undefined = startsHere ? screen.data : listQuery.data;
  const students = useMemo(() => list?.students ?? [], [list]);

  // Only the academic years that students exist for (the year on screen is kept so it never shows blank).
  const years = useMemo(() => {
    const all = new Set(screen.data?.years ?? []);
    if (year !== undefined) all.add(year);
    return [...all].sort((a, b) => b - a);
  }, [screen.data, year]);
  const branch = branches.find((b) => b.id === branchId);
  const partOneOptions = useMemo(() => screen.data?.partOneOptions ?? [], [screen.data]);
  const regulations = useMemo(() => screen.data?.regulations ?? [], [screen.data]);

  // A new Part I choice is saved at once and added to the cached list, so no reload is needed.
  const addPartOne = async (name: string): Promise<LookupOption> => {
    const option = await studentsApi.addPartOne(name);
    queryClient.setQueryData<StudentsScreen>(['students', 'screen'], (old) =>
      old ? { ...old, partOneOptions: [...old.partOneOptions, option].sort((a, b) => a.name.localeCompare(b.name)) } : old,
    );
    return option;
  };

  const isNew = selection?.type === 'new';
  const activeId = selection?.type === 'student' ? selection.id : (list?.selected?.id ?? null);

  // Choosing another student is one call; the first student's detail came with the list.
  const detailQuery = useQuery({
    queryKey: ['students', 'detail', activeId],
    queryFn: () => studentsApi.detail(activeId as number),
    enabled: !isNew && activeId !== null,
    staleTime: 30_000,
  });
  const detail = isNew || activeId === null ? undefined : detailQuery.data;

  const initial = useMemo<StudentFields | null>(() => (isNew ? emptyStudent() : detail ? asFields(detail) : null), [isNew, detail]);
  const initialKey = isNew ? `new:${year}:${branchId}` : detail ? `${detail.id}:${detail.updatedAt}` : 'none';

  // Reload the form whenever a different student (or a freshly saved version) arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<StudentFields>(emptyStudent);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['students'] });
    setSelection(id === null ? null : { type: 'student', id });
    setErrors([]);
    setFieldErrors({});
  };

  const save = useMutation({
    mutationFn: () =>
      isNew
        ? studentsApi.create({ ...form, academicYear: year as number, branchId: branchId as number } as StudentCreateInput)
        : studentsApi.update(activeId as number, form as StudentUpdateInput),
    onSuccess: async (result) => {
      let current = result;
      if (isNew && pendingPhoto) {
        try {
          await studentsApi.setPhoto(result.id, pendingPhoto);
          current = await studentsApi.detail(result.id);
        } catch {
          setErrors(['The student was saved, but the photo could not be uploaded. Choose it again.']);
        }
        setPendingPhoto(null);
      }
      queryClient.setQueryData(['students', 'detail', current.id], current);
      afterChange(current.id);
      setSaved(true);
    },
    onError: (error) => {
      const { fields, general } = splitErrors(error, FIELD_KEYS);
      setFieldErrors(fields);
      setErrors(general);
    },
  });
  const remove = useMutation({
    mutationFn: () => studentsApi.remove(activeId as number),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['students', 'detail', activeId] });
      afterChange(null);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const busy = save.isPending || remove.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const reset = (next: Selection | null) => {
    setSelection(next);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
    setPendingPhoto(null);
  };
  const changeFilter = async (change: Partial<typeof filter>) => {
    if (!(await confirmDiscard())) return;
    setFilter({ ...filter, ...change });
    reset(null);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
  // The three-dots menu in the list header. Add a feature button by adding an entry here.
  // The export carries parent contact and identification numbers, so it needs Full access (the same as the import).
  const [exporting, setExporting] = useState(false);
  const runExport = async (allBranches: boolean) => {
    if (year === undefined) return;
    setExporting(true);
    try {
      const blob = await studentsApi.exportFile(year, allBranches ? undefined : (branchId ?? undefined));
      downloadBlob(blob, `students-${year}-${allBranches ? 'all-branches' : fileSlug(branch?.name ?? 'branch')}.xlsx`);
    } catch (error) {
      setErrors(errorLines(error));
    } finally {
      setExporting(false);
    }
  };
  const menuActions: RailAction[] = [
    ...(canEdit ? [{ key: 'import', label: 'Import students from Excel', icon: ImportIcon, onClick: () => void confirmDiscard().then((ok) => ok && setImporting(true)) }] : []),
    ...(canEdit && branchId !== null && year !== undefined
      ? [{ key: 'register-numbers', label: 'Register numbers', icon: NumberIcon, onClick: () => void confirmDiscard().then((ok) => ok && setNumbering(true)) }]
      : []),
    ...(canEdit && branchId !== null
      ? [{ key: 'export-branch', label: 'Export this branch to Excel', icon: ExportIcon, disabled: exporting, onClick: () => void runExport(false) }]
      : []),
    ...(canEdit
      ? [{ key: 'export-all', label: 'Export all branches to Excel', icon: ExportAllIcon, disabled: exporting, onClick: () => void runExport(true) }]
      : []),
  ];

  const context = year !== undefined && branch ? `${year} · ${branch.name}` : undefined;

  let emptyText = 'Choose a student on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Programmes & Branches first.';
  else if (students.length === 0) emptyText = canEdit ? 'No students here yet. Use "New student" to add the first one.' : 'No students here yet.';

  return (
    <MasterDetail
      storageKey="students"
      listTitle="Students"
      listCount={students.length}
      listActions={
        <>
          {canEdit && branchId !== null && (
            <button
              type="button"
              onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))}
              className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2"
            >
              New student
            </button>
          )}
          <ActionMenu actions={menuActions} />
        </>
      }
      list={
        <StudentList
          years={years}
          year={year ?? new Date().getFullYear()}
          onYear={(y) => changeFilter({ year: y })}
          branches={yearBranches}
          branchId={branchId}
          onBranch={(id) => changeFilter({ branchId: id })}
          students={students}
          selectedId={isNew ? null : activeId}
          loading={screen.isLoading || listQuery.isFetching}
          onSelect={(id) => void confirmDiscard().then((ok) => ok && reset({ type: 'student', id }))}
        />
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Biodata"
      detailStatus={status}
      detailActions={
        canEdit && initial ? (
          <>
            {!isNew && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void askConfirm(`Delete "${detail?.name}"? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())}
                className={`${btn} border-line bg-surface text-bad`}
              >
                Delete
              </button>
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
          <StudentForm
            key={initialKey}
            form={form}
            fieldErrors={fieldErrors}
            onChange={(next) => {
              // Editing a field clears the message under it.
              const changed = Object.keys(fieldErrors).filter((k) => JSON.stringify(form[k as keyof StudentFields]) !== JSON.stringify(next[k as keyof StudentFields]));
              if (changed.length > 0) setFieldErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => !changed.includes(k))));
              setForm(next);
              setSaved(false);
            }}
            context={context}
            sensitiveHidden={detail?.sensitiveHidden ?? false}
            partOneOptions={partOneOptions}
            onAddPartOne={addPartOne}
            regulations={regulations}
            photo={
              <StudentPhoto
                studentId={isNew ? null : activeId}
                photoUpdatedAt={isNew ? null : (detail?.photoUpdatedAt ?? null)}
                pending={pendingPhoto}
                onPending={setPendingPhoto}
                disabled={!canEdit}
              />
            }
          />
        </fieldset>
      )}
      <StudentImportDialog open={importing} onClose={() => setImporting(false)} />
      {year !== undefined && branchId !== null && (
        <RegisterNumberDialog
          open={numbering}
          onClose={() => setNumbering(false)}
          year={year}
          branchId={branchId}
          branchName={branch?.name ?? ''}
        />
      )}
    </MasterDetail>
  );
}
