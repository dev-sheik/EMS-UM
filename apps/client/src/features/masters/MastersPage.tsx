import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MASTER_LISTS, MENUS, type MasterEntry, type MasterList, type MastersScreen } from '@ems/shared';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { errorLines } from '../../lib/errors';

const mastersApi = {
  screen: async () => (await api.get<MastersScreen>('/masters')).data,
  addYear: async (list: MasterList, year: number) => (await api.post<MastersScreen>(`/masters/${list}/years`, { year })).data,
  addName: async (list: MasterList, name: string) => (await api.post<MastersScreen>(`/masters/${list}/names`, { name })).data,
  rename: async (list: MasterList, id: number, name: string) => (await api.put<MastersScreen>(`/masters/${list}/names/${id}`, { name })).data,
  remove: async (list: MasterList, id: number) => (await api.delete<MastersScreen>(`/masters/${list}/${id}`)).data,
};

const NOTES: Record<MasterList, string> = {
  batches: 'Admission years, for example 2025. Every batch / academic year drop-down (Programmes, Subjects, Students, Nominal Roll, Mark Entry …) lists these.',
  regulations: 'The year a regulation starts, for example 2024. A regulation usually changes once in four years. Every regulation drop-down lists these.',
  boards: 'Boards a subject or staff member belongs to. The Subjects and Staff screens choose from this list.',
  departments: 'Departments a subject or staff member belongs to. The Subjects and Staff screens choose from this list.',
};

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const btn = 'rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-50';

/**
 * Setup → Entity Setting: the lists other screens choose from. Entries can be added; boards
 * and departments can be renamed; an entry that is in use cannot be deleted.
 */
export default function MastersPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('academic-masters', 'FULL');

  // Another screen can open a list ready for a new entry: ?list=batches&new=1 (Programmes → "New Batch").
  const [params] = useSearchParams();
  const asked = MASTER_LISTS.find((l) => l.key === params.get('list'))?.key;
  const focusNew = params.get('new') === '1';
  // ?from=<screen key>: the screen that sent the user here, offered as a way back.
  const navigate = useNavigate();
  const fromKey = params.get('from');
  const from = MENUS.flatMap((m) => m.modules.map((mod) => ({ path: `/${m.key}/${mod.key}`, key: mod.key, name: mod.name }))).find((m) => m.key === fromKey);
  // The batch added here, so the screen gone back to opens on it.
  const [addedBatch, setAddedBatch] = useState<number | null>(null);
  const goBack = () => from && navigate(addedBatch === null ? from.path : `${from.path}?batch=${addedBatch}`);
  const [active, setActive] = useState<MasterList>(asked ?? 'batches');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');

  const screen = useQuery({ queryKey: ['masters'], queryFn: mastersApi.screen });
  const def = MASTER_LISTS.find((l) => l.key === active)!;
  const entries: MasterEntry[] = screen.data?.[active] ?? [];

  // Every screen that lists batches, regulations, boards or departments reads them again after a change.
  const done = (data: MastersScreen, message: string) => {
    queryClient.setQueryData(['masters'], data);
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'masters' });
    setErrors([]);
    setNotice(message);
  };
  const failed = (error: unknown) => {
    setNotice('');
    setErrors(errorLines(error));
  };

  const add = useMutation({
    mutationFn: () => {
      const text = draft.trim();
      if (def.kind === 'year') {
        if (!/^\d{4}$/.test(text)) throw new Error('Enter a year such as 2025.');
        return mastersApi.addYear(active, Number(text));
      }
      if (text === '') throw new Error('Enter a name.');
      return mastersApi.addName(active, text);
    },
    onSuccess: (data) => {
      done(data, `${draft.trim()} added.${from ? ` Use "Back to ${from.name}" to return.` : ''}`);
      if (active === 'batches') setAddedBatch(Number(draft.trim()));
      setDraft('');
    },
    onError: failed,
  });
  const rename = useMutation({
    mutationFn: (e: { id: number; name: string }) => mastersApi.rename(active, e.id, e.name.trim()),
    onSuccess: (data, e) => {
      done(data, `Renamed to ${e.name.trim()}.`);
      setEditing(null);
    },
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (e: MasterEntry) => mastersApi.remove(active, e.id),
    onSuccess: (data, e) => done(data, `${e.value} deleted.`),
    onError: failed,
  });
  const busy = add.isPending || rename.isPending || remove.isPending;

  const choose = (list: MasterList) => {
    setActive(list);
    setDraft('');
    setEditing(null);
    setErrors([]);
    setNotice('');
  };

  return (
    <MasterDetail
      storageKey="academic-masters"
      listTitle="Lists"
      listCount={MASTER_LISTS.length}
      list={
        <table className="w-full border-collapse text-[13px]">
          <thead className="bg-surface-2 text-left text-xs text-fg">
            <tr>
              <th className="px-2 py-1.5 font-bold">List</th>
              <th className="px-2 py-1.5 text-right font-bold">Entries</th>
            </tr>
          </thead>
          <tbody>
            {MASTER_LISTS.map((l) => (
              <tr
                key={l.key}
                aria-current={active === l.key}
                onClick={() => choose(l.key)}
                className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
              >
                <td className="px-2 py-1.5">
                  <button type="button" className="text-left">{l.title}</button>
                </td>
                <td className="px-2 py-1.5 text-right">{screen.data?.[l.key].length ?? '…'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
      detailTitle={def.title}
      detailActions={
        from && (
          <button type="button" onClick={goBack} className="rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg hover:border-brand-2">
            ← Back to {from.name}
          </button>
        )
      }
    >
      <SectionBar aside={`${entries.length} ${entries.length === 1 ? def.singular : def.title.toLowerCase()}`}>{def.title}</SectionBar>
      <p className="px-3.5 pt-3 text-[12.5px] text-muted">{NOTES[active]}</p>

      {errors.length > 0 && (
        <div role="alert" className="mx-3.5 mt-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>That could not be done.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {notice && <p role="status" className="mx-3.5 mt-3 text-[12.5px] text-ok">{notice}</p>}

      {canEdit && (
        <form
          className="flex max-w-md items-end gap-2 px-3.5 pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <div className="flex-1">
            <label htmlFor="m-new" className="mb-0.5 block text-xs text-muted">
              {def.kind === 'year' ? `New ${def.singular} (year)` : `New ${def.singular}`}
            </label>
            <input
              id="m-new"
              autoFocus={focusNew}
              className={inputCls}
              value={draft}
              autoComplete="off"
              inputMode={def.kind === 'year' ? 'numeric' : undefined}
              maxLength={def.kind === 'year' ? 4 : 120}
              placeholder={def.kind === 'year' ? 'e.g. 2026' : ''}
              onChange={(e) => setDraft(def.kind === 'year' ? e.target.value.replace(/\D/g, '').slice(0, 4) : e.target.value)}
            />
          </div>
          <button type="submit" disabled={busy || draft.trim() === ''} className={`${btn} border-brand bg-brand py-1.5 text-brand-fg`}>
            {add.isPending ? 'Adding…' : 'Add'}
          </button>
        </form>
      )}

      <div className="px-3.5 py-3">
        {screen.isLoading ? (
          <p className="text-muted">Loading…</p>
        ) : screen.isError ? (
          <p className="text-muted">Could not load this screen.</p>
        ) : entries.length === 0 ? (
          <p className="text-muted">No {def.title.toLowerCase()} yet.{canEdit ? ' Add the first one above.' : ''}</p>
        ) : (
          <table className="w-full max-w-3xl border-collapse text-[13px] [&_td]:border [&_td]:border-line [&_th]:border [&_th]:border-line">
            <thead className="bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="w-14 px-2 py-1.5 font-bold">S.No</th>
                <th className="px-2 py-1.5 font-bold">{def.kind === 'year' ? 'Year' : 'Name'}</th>
                <th className="px-2 py-1.5 font-bold">Used by</th>
                {canEdit && <th className="w-40 px-2 py-1.5 font-bold">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {entries.map((e, i) => (
                <tr key={e.id}>
                  <td className="px-2 py-1.5">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    {editing?.id === e.id ? (
                      <input
                        autoFocus
                        aria-label={`New name for ${e.value}`}
                        className={inputCls}
                        maxLength={120}
                        value={editing.name}
                        onChange={(ev) => setEditing({ id: e.id, name: ev.target.value })}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter') rename.mutate(editing);
                          if (ev.key === 'Escape') setEditing(null);
                        }}
                      />
                    ) : (
                      e.value
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-muted">{e.usedBy || 'Not used'}</td>
                  {canEdit && (
                    <td className="px-2 py-1.5">
                      <div className="flex gap-1.5">
                        {def.kind === 'name' &&
                          (editing?.id === e.id ? (
                            <>
                              <button type="button" disabled={busy || editing.name.trim() === ''} onClick={() => rename.mutate(editing)} className={`${btn} border-brand bg-brand text-brand-fg`}>
                                Save
                              </button>
                              <button type="button" disabled={busy} onClick={() => setEditing(null)} className={`${btn} border-line bg-surface text-fg`}>
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button type="button" disabled={busy} onClick={() => setEditing({ id: e.id, name: e.value })} className={`${btn} border-line bg-surface text-fg`}>
                              Rename
                            </button>
                          ))}
                        {editing?.id !== e.id && (
                          <button
                            type="button"
                            disabled={busy || e.usedBy !== ''}
                            title={e.usedBy ? `In use: ${e.usedBy}` : `Delete ${e.value}`}
                            onClick={() => window.confirm(`Delete ${def.singular} ${e.value}?`) && remove.mutate(e)}
                            className={`${btn} border-line bg-surface text-fg`}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </MasterDetail>
  );
}
