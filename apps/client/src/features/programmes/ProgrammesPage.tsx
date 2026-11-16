import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CHILD_KIND,
  KIND_LABEL,
  emptyLevelConfig,
  type ProgrammeCreateInput,
  type ProgrammeKind,
  type ProgrammeUpdateInput,
} from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { errorLines } from '../../lib/errors';
import { programmesApi } from './api';
import { emptyForm, fromDetail, toPayload, type ProgrammeForm as FormState } from './formState';
import { ProgrammeForm } from './ProgrammeForm';
import { ProgrammeList } from './ProgrammeList';

type Selection =
  | { type: 'node'; id: number }
  // baseId: a new academic-year version of this record (basic and academic details are copied from it).
  | { type: 'new'; parentId: number | null; baseId?: number };

export default function ProgrammesPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('programmes-branches', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // One call for the first view: the whole hierarchy and the first level's detail.
  const screen = useQuery({
    queryKey: ['programmes', 'screen'],
    queryFn: async () => {
      const data = await programmesApi.screen();
      if (data.selected) queryClient.setQueryData(['programmes', 'detail', data.selected.id], data.selected);
      return data;
    },
  });
  const nodes = useMemo(() => screen.data?.nodes ?? [], [screen.data]);

  const active: Selection | null =
    selection ?? (screen.data?.selected ? { type: 'node', id: screen.data.selected.id } : null);
  const isNew = active?.type === 'new';
  const activeId = active?.type === 'node' ? active.id : null;

  // Selecting another node is one more call; the first level's detail is already cached.
  const detailQuery = useQuery({
    queryKey: ['programmes', 'detail', activeId],
    queryFn: () => programmesApi.detail(activeId as number),
    enabled: activeId !== null,
    staleTime: 30_000,
  });
  const detail = activeId === null ? undefined : detailQuery.data;

  // What kind of node is on screen, and where it sits.
  const parentNode = isNew && active.parentId !== null ? nodes.find((n) => n.id === active.parentId) : undefined;
  const kind: ProgrammeKind | null = isNew
    ? parentNode ? (CHILD_KIND[parentNode.kind] ?? 'BRANCH') : 'LEVEL'
    : (detail?.kind ?? null);

  const baseId = isNew ? (active.baseId ?? null) : null;
  const baseDetail = useQuery({
    queryKey: ['programmes', 'detail', baseId],
    queryFn: () => programmesApi.detail(baseId as number),
    enabled: baseId !== null,
    staleTime: 30_000,
  }).data;

  const context = useMemo(() => {
    if (isNew) {
      if (baseDetail) return `New academic year of ${baseDetail.name}`;
      if (!parentNode) return 'New level';
      const chain: string[] = [];
      for (let n: typeof parentNode | undefined = parentNode; n; n = nodes.find((x) => x.id === n!.parentId)) chain.unshift(n.name);
      return `New ${KIND_LABEL[kind ?? 'BRANCH'].toLowerCase()} under ${chain.join(' › ')}`;
    }
    return detail ? `${KIND_LABEL[detail.kind]}${detail.path.length ? ` · under ${detail.path.map((p) => p.name).join(' › ')}` : ''}` : undefined;
  }, [isNew, baseDetail, parentNode, nodes, kind, detail]);

  const parentLabel = useMemo(() => {
    if (isNew) {
      const chain: string[] = [];
      for (let n: typeof parentNode | undefined = parentNode; n; n = nodes.find((x) => x.id === n!.parentId)) chain.unshift(n.name);
      return chain.join(' › ');
    }
    return detail?.path.map((p) => p.name).join(' › ') ?? '';
  }, [isNew, parentNode, nodes, detail]);

  // A new category or branch starts from its parent's configuration, so only the differences need editing.
  const newParentId = isNew ? active.parentId : null;
  const parentDetail = useQuery({
    queryKey: ['programmes', 'detail', newParentId],
    queryFn: () => programmesApi.detail(newParentId as number),
    enabled: newParentId !== null,
    staleTime: 30_000,
  }).data;

  const initial = useMemo<FormState | null>(() => {
    if (isNew) {
      // A new academic-year version: basic and academic details carry over; fees and the academic year start empty.
      if (baseId !== null) {
        if (!baseDetail) return null;
        const config = emptyLevelConfig();
        config.years = baseDetail.config.years;
        config.semesters = baseDetail.config.semesters;
        config.needPartNumber = baseDetail.config.needPartNumber;
        return { ...emptyForm(), code: baseDetail.code, name: baseDetail.name, shortName: baseDetail.shortName, academicYear: '', config };
      }
      if (newParentId === null) return emptyForm();
      return parentDetail ? { ...emptyForm(), config: structuredClone(parentDetail.config) } : null;
    }
    return detail ? fromDetail(detail) : null;
  }, [isNew, baseId, baseDetail, newParentId, parentDetail, detail]);
  const initialKey = isNew ? `new:${active.parentId}:${active.baseId ?? ''}` : detail ? `${detail.id}:${detail.updatedAt}` : 'none';

  // Reload the form whenever a different node (or a freshly saved version) arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  if (loadedKey !== initialKey && initial) {
    setLoadedKey(initialKey);
    setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['programmes', 'screen'] });
    setSelection(id === null ? null : { type: 'node', id });
    setErrors([]);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = toPayload(form);
      return isNew
        ? programmesApi.create({ ...payload, parentId: active.parentId } as ProgrammeCreateInput)
        : programmesApi.update(activeId as number, payload as ProgrammeUpdateInput);
    },
    onSuccess: (result) => {
      queryClient.setQueryData(['programmes', 'detail', result.id], result);
      afterChange(result.id);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const clone = useMutation({
    mutationFn: () => programmesApi.clone(activeId as number),
    onSuccess: (result) => {
      queryClient.setQueryData(['programmes', 'detail', result.id], result);
      afterChange(result.id);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const remove = useMutation({
    mutationFn: () => programmesApi.remove(activeId as number),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['programmes', 'detail', activeId] });
      afterChange(null);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const [notice, setNotice] = useState('');
  const copyDown = useMutation({
    mutationFn: (id: number) => programmesApi.copyChildren(id),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['programmes', 'screen'] });
      setErrors([]);
      setNotice(`${result.created} created${result.skipped ? `, ${result.skipped} already there` : ''}.`);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const busy = copyDown.isPending || save.isPending || clone.isPending || remove.isPending;

  const confirmDiscard = () => !dirty || window.confirm('Discard your unsaved changes?');
  const select = (id: number) => {
    if (!confirmDiscard()) return;
    setSelection({ type: 'node', id });
    setNotice('');
    setErrors([]);
    setSaved(false);
  };
  const startNew = (parentId: number | null) => {
    if (!confirmDiscard()) return;
    setSelection({ type: 'new', parentId });
    setErrors([]);
    setSaved(false);
  };
  const startNewVersion = () => {
    if (!detail || !confirmDiscard()) return;
    setSelection({ type: 'new', parentId: detail.parentId, baseId: detail.id });
    setErrors([]);
    setSaved(false);
  };
  const change = (next: FormState) => {
    setForm(next);
    setSaved(false);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  return (
    <MasterDetail
      storageKey="programmes"
      listTitle="Programmes & Branches"
      listActions={
        canEdit && (
          <>
            <button type="button" onClick={() => startNew(null)} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
              New level
            </button>
            <button
              type="button"
              disabled={busy || detail?.kind !== 'LEVEL'}
              onClick={startNewVersion}
              className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50"
              title={detail?.kind === 'LEVEL' ? 'Start the same record for another academic year: basic and academic details are kept, everything else is empty' : 'Select a level to start a new regulation'}
            >
              New regulation
            </button>
          </>
        )
      }
      list={
        <ProgrammeList
          nodes={nodes}
          selectedId={activeId}
          canEdit={canEdit}
          onSelect={select}
          onNew={(parentId) => startNew(parentId)}
          onCopyDown={(id) => copyDown.mutate(id)}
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
                <button type="button" disabled={busy} onClick={() => clone.mutate()} className={`${btn} border-line bg-surface text-fg`} title="Copy this and its configuration (not what is under it)">
                  Clone
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => window.confirm(`Delete "${detail?.name}"? This cannot be undone.`) && remove.mutate()}
                  className={`${btn} border-line bg-surface text-bad`}
                >
                  Delete
                </button>
              </>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => change(initial)} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || busy} onClick={() => save.mutate()} className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : undefined
      }
    >
      {notice && (
        <div role="status" className="m-3 rounded bg-surface-2 px-3 py-2 text-[13px]">
          {notice}
        </div>
      )}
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
      {initial === null || kind === null ? (
        <p className="p-4 text-muted">
          {screen.isError
            ? 'Could not load this screen.'
            : screen.isLoading
              ? 'Loading…'
              : nodes.length === 0
                ? 'There are no programmes yet.'
                : 'Choose a programme on the left.'}
        </p>
      ) : (
        // A read-only user sees the data but cannot change it.
        <fieldset disabled={!canEdit} className="contents">
          <ProgrammeForm key={initialKey} kind={kind} context={context} parentLabel={parentLabel} form={form} onChange={change} />
        </fieldset>
      )}
    </MasterDetail>
  );
}
