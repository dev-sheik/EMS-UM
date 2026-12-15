import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { emptyStaff, type LookupOption, type StaffDetail, type StaffFields, type StaffInput, type StaffScreen } from '@ems/shared';
import { ActionMenu } from '../../components/ActionMenu';
import { ExportIcon, ImportIcon, type RailAction } from '../../components/ActionRail';
import { MasterDetail } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { downloadBlob } from '../../lib/download';
import { errorLines, splitErrors } from '../../lib/errors';
import { staffApi } from './api';
import { StaffForm } from './StaffForm';
import { StaffImportDialog } from './StaffImportDialog';
import { StaffList } from './StaffList';
import { askConfirm } from '../../lib/confirm';

const FIELD_KEYS = new Set(Object.keys(emptyStaff()));

type Selection = { type: 'staff'; id: number } | { type: 'new' };

const asFields = (d: StaffDetail): StaffFields => {
  const fields: Partial<StaffDetail> = { ...d };
  delete fields.id;
  delete fields.sensitiveHidden;
  delete fields.updatedAt;
  return fields as StaffFields;
};

export default function StaffPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('staff', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // One call for the first view: the list, the pick-lists and the first person's detail.
  const screen = useQuery({
    queryKey: ['staff', 'screen'],
    queryFn: async () => {
      const data = await staffApi.screen();
      if (data.selected) queryClient.setQueryData(['staff', 'detail', data.selected.id], data.selected);
      return data;
    },
  });
  const staff = useMemo(() => screen.data?.staff ?? [], [screen.data]);
  const departments = useMemo(() => screen.data?.departments ?? [], [screen.data]);
  const boards = useMemo(() => screen.data?.boards ?? [], [screen.data]);

  const active: Selection | null = selection ?? (screen.data?.selected ? { type: 'staff', id: screen.data.selected.id } : null);
  const isNew = active?.type === 'new';
  const activeId = active?.type === 'staff' ? active.id : null;

  // Choosing another person is one more call; the first person's detail is already cached.
  const detailQuery = useQuery({
    queryKey: ['staff', 'detail', activeId],
    queryFn: () => staffApi.detail(activeId as number),
    enabled: activeId !== null,
    staleTime: 30_000,
  });
  const detail = activeId === null ? undefined : detailQuery.data;

  const initial = useMemo<StaffFields | null>(() => (isNew ? emptyStaff() : detail ? asFields(detail) : null), [isNew, detail]);
  const initialKey = isNew ? 'new' : detail ? `${detail.id}:${detail.updatedAt}` : 'none';

  // Reload the form whenever a different person (or a freshly saved version) arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<StaffFields>(emptyStaff);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const addToList = (field: 'boards' | 'departments', add: (name: string) => Promise<LookupOption>) => async (name: string) => {
    const option = await add(name);
    queryClient.setQueryData<StaffScreen>(['staff', 'screen'], (old) =>
      old ? { ...old, [field]: [...old[field], option].sort((a, b) => a.name.localeCompare(b.name)) } : old,
    );
    return option;
  };

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['staff', 'screen'] });
    // Handling subjects are shared with the Subjects screen, so what it shows may have changed too.
    void queryClient.invalidateQueries({ queryKey: ['subjects'] });
    setSelection(id === null ? null : { type: 'staff', id });
    setErrors([]);
    setFieldErrors({});
  };

  const save = useMutation({
    mutationFn: () => (isNew ? staffApi.create(form as StaffInput) : staffApi.update(activeId as number, form as StaffInput)),
    onSuccess: (result) => {
      queryClient.setQueryData(['staff', 'detail', result.id], result);
      afterChange(result.id);
      setSaved(true);
    },
    onError: (error) => {
      const { fields, general } = splitErrors(error, FIELD_KEYS);
      setFieldErrors(fields);
      setErrors(general);
    },
  });
  const remove = useMutation({
    mutationFn: () => staffApi.remove(activeId as number),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['staff', 'detail', activeId] });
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
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  // The slim panel on the left edge. Add a feature button by adding an entry here.
  // The export carries contact and bank details, so it needs Full access (the same as the import).
  const runExport = async () => {
    setExporting(true);
    try {
      downloadBlob(await staffApi.exportFile(), 'staff.xlsx');
    } catch (error) {
      setErrors(errorLines(error));
    } finally {
      setExporting(false);
    }
  };
  const menuActions: RailAction[] = canEdit
    ? [
        { key: 'import', label: 'Import staff from Excel', icon: ImportIcon, onClick: () => void confirmDiscard().then((ok) => ok && setImporting(true)) },
        { key: 'export', label: 'Export staff to Excel', icon: ExportIcon, disabled: exporting, onClick: () => void runExport() },
      ]
    : [];
  const context = isNew ? 'New staff member' : detail ? `${detail.category === 'INTERNAL' ? 'Internal' : 'External'} staff` : undefined;

  let emptyText = 'Choose a person on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (staff.length === 0) emptyText = canEdit ? 'There is no staff yet. Use "New staff" to add the first one.' : 'There is no staff yet.';

  return (
    <MasterDetail
      storageKey="staff"
      listTitle="Staff"
      listCount={staff.length}
      listActions={
        <>
          {canEdit && (
            <button
              type="button"
              onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))}
              className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2"
            >
              New staff
            </button>
          )}
          <ActionMenu actions={menuActions} />
        </>
      }
      list={
        <StaffList
          staff={staff}
          departments={departments}
          selectedId={activeId}
          onSelect={(id) => void confirmDiscard().then((ok) => ok && reset({ type: 'staff', id }))}
        />
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Dashboard"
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
          <StaffForm
            key={initialKey}
            form={form}
            fieldErrors={fieldErrors}
            onChange={(next) => {
              // Editing a field clears the message under it.
              const changed = Object.keys(fieldErrors).filter((k) => JSON.stringify(form[k as keyof StaffFields]) !== JSON.stringify(next[k as keyof StaffFields]));
              if (changed.length > 0) setFieldErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => !changed.includes(k))));
              setForm(next);
              setSaved(false);
            }}
            context={context}
            departments={departments}
            boards={boards}
            onAddDepartment={addToList('departments', staffApi.addDepartment)}
            onAddBoard={addToList('boards', staffApi.addBoard)}
            subjectYears={screen.data?.subjectYears ?? []}
            branches={screen.data?.branches ?? []}
            sensitiveHidden={detail?.sensitiveHidden ?? false}
          />
        </fieldset>
      )}
      <StaffImportDialog open={importing} onClose={() => setImporting(false)} />
    </MasterDetail>
  );
}
