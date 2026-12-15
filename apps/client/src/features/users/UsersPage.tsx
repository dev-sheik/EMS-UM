import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UserCreateInput, UserListItem, UserStatus, UserUpdateInput } from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { splitErrors } from '../../lib/errors';
import { usersApi } from './api';
import { emptyForm, fromDetail, toPayload, type FormState } from './formState';
import { UserForm } from './UserForm';
import { askConfirm } from '../../lib/confirm';

const FIELD_KEYS = new Set(['loginId', 'name', 'commencesOn', 'expiresOn', 'password', 'restrictions', 'roleIds', 'overrides']);

const STATUS: Record<UserStatus, { label: string; cls: string }> = {
  ACTIVE: { label: 'Active', cls: 'bg-ok-bg text-ok' },
  INACTIVE: { label: 'Inactive', cls: 'bg-bad-bg text-bad' },
  EXPIRED: { label: 'Expired', cls: 'bg-warn-bg text-warn' },
  NOT_STARTED: { label: 'Not started', cls: 'bg-warn-bg text-warn' },
};

export default function UsersPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null);
  // Counts clicks on "New user", so the cursor goes to the first field every time.
  const [newClicks, setNewClicks] = useState(0);
  const [search, setSearch] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  // One call for the first view: list, roles and the first user's detail.
  const screen = useQuery({
    queryKey: ['users', 'screen'],
    queryFn: async () => {
      const data = await usersApi.screen();
      if (data.selected) queryClient.setQueryData(['users', 'detail', data.selected.id], data.selected);
      return data;
    },
  });
  const roles = screen.data?.roles ?? [];
  const activeId = selectedId ?? screen.data?.selected?.id ?? null;
  const isNew = activeId === 'new';

  // Selecting another user is one more call; the first user's detail is already cached.
  const detailQuery = useQuery({
    queryKey: ['users', 'detail', activeId],
    queryFn: () => usersApi.detail(activeId as number),
    enabled: typeof activeId === 'number',
    staleTime: 30_000,
  });
  const detail = typeof activeId === 'number' ? detailQuery.data : undefined;

  const initial = useMemo<FormState | null>(
    () => (isNew ? emptyForm() : detail ? fromDetail(detail) : null),
    [isNew, detail],
  );
  const initialKey = isNew ? 'new' : detail ? `${detail.id}:${detail.updatedAt}` : 'none';

  // Reload the form whenever a different user (or a newly saved version) arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const save = useMutation({
    mutationFn: () =>
      isNew
        ? usersApi.create(toPayload(form, true) as UserCreateInput)
        : usersApi.update(activeId as number, toPayload(form, false) as UserUpdateInput),
    onSuccess: (result) => {
      queryClient.setQueryData(['users', 'detail', result.id], result);
      void queryClient.invalidateQueries({ queryKey: ['users', 'screen'] });
      setSelectedId(result.id);
      setErrors([]);
      setFieldErrors({});
      setSaved(true);
    },
    onError: (error) => {
      const { fields, general } = splitErrors(error, FIELD_KEYS);
      setFieldErrors(fields);
      setErrors(general);
    },
  });

  const choose = async (id: number | 'new') => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setSelectedId(id);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const change = (next: FormState) => {
    // Editing a field clears the message under it.
    const changed = Object.keys(fieldErrors).filter((k) => JSON.stringify(form[k as keyof FormState]) !== JSON.stringify(next[k as keyof FormState]));
    if (changed.length > 0) setFieldErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([k]) => !changed.includes(k))));
    setForm(next);
    setSaved(false);
  };

  const users = (screen.data?.users ?? []).filter((u) =>
    `${u.loginId} ${u.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const list = (
    <>
      <input
        type="search"
        aria-label="Search users"
        placeholder="Search login ID or name"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="m-2 block w-[calc(100%-1rem)] rounded border border-line bg-surface-2 px-2.5 py-1.5"
      />
      <ul className="pb-1.5">
        {screen.isLoading && <li className="p-3 text-muted">Loading…</li>}
        {screen.isError && <li className="p-3 text-bad">Could not load users.</li>}
        {users.map((u: UserListItem) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => choose(u.id)}
              aria-current={u.id === activeId}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 border-b border-l-[3px] border-b-line border-l-transparent px-3 py-2 text-left hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
            >
              <b className="font-mono text-[13px] font-semibold">{u.loginId}</b>
              <span className={`row-span-2 self-center rounded-full px-2 text-[11.5px] ${STATUS[u.status].cls}`}>
                {STATUS[u.status].label}
              </span>
              <span className="truncate text-[12.5px] text-muted">
                {u.name}
                {u.roleNames.length ? ` · ${u.roleNames.join(', ')}` : ''}
              </span>
            </button>
          </li>
        ))}
        {!screen.isLoading && users.length === 0 && <li className="p-3 text-muted">No users match.</li>}
      </ul>
    </>
  );

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';

  return (
    <MasterDetail
      storageKey="users"
      listTitle="Users"
      listCount={screen.data?.users.length}
      listActions={
        <button
          type="button"
          onClick={() => {
            choose('new');
            setNewClicks((n) => n + 1);
          }}
          className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2"
        >
          New user
        </button>
      }
      list={list}
      focusFirstOn={isNew ? newClicks : null}
      detailTitle="Dashboard"
      detailStatus={status}
      detailActions={
        <>
          <button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={() => {
              if (!initial) return;
              change(initial);
              setErrors([]);
              setFieldErrors({});
            }}
            className="rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={() => save.mutate()}
            className="rounded border border-brand bg-brand px-3 py-1 text-xs font-medium text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface"
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      {errors.length > 0 && (
        <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>The user could not be saved.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {initial === null ? (
        <p className="p-4 text-muted">{screen.isError ? 'Could not load this screen.' : 'Loading…'}</p>
      ) : (
        <UserForm key={initialKey} form={form} fieldErrors={fieldErrors} onChange={change} roles={roles} isNew={isNew} />
      )}
    </MasterDetail>
  );
}
