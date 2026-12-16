import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CHILD_KIND,
  FEE_FIELDS,
  KIND_LABEL,
  type ProgrammeCreateInput,
  type ProgrammeKind,
  type ProgrammeUpdateInput,
} from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { errorLines, splitErrors } from '../../lib/errors';
import { programmesApi } from './api';
import { emptyForm, fromDetail, toPayload, type ProgrammeForm as FormState } from './formState';
import { ProgrammeForm } from './ProgrammeForm';
import { ProgrammeList } from './ProgrammeList';
import { askConfirm } from '../../lib/confirm';

/** Form fields whose validation message is shown beside them (the rest of the configuration has no visible input). */
const FIELD_KEYS = new Set(['code', 'name', 'shortName', 'academicYear', 'regulationYear', 'config.years', 'config.semesters', ...FEE_FIELDS.map((f) => `config.fees.${f.key}`)]);

const valueAt = (form: unknown, path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], form);

type Selection = { type: 'node'; id: number } | { type: 'new'; parentId: number | null };

export default function ProgrammesPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { can } = useAccess();
  const canEdit = can('programmes-branches', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  // ?batch=2028 (back from adding a batch under Setup → Entity Setting) opens the list on that batch.
  const [params] = useSearchParams();
  const [pickedYear, setPickedYear] = useState<number | null>(() => (/^\d{4}$/.test(params.get('batch') ?? '') ? Number(params.get('batch')) : null));
  // "New regulation": the chosen academic year gets its own details, starting without fees.
  const [forceNew, setForceNew] = useState(false);
  // The year the list was on when a new regulation was started; the list stays there until that regulation is saved.
  const [draftFrom, setDraftFrom] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name ("code", "config.years", "config.fees.lateFee"). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  // One call for the first view: the whole hierarchy and the first level's details for the newest academic year.
  const screen = useQuery({
    queryKey: ['programmes', 'screen'],
    queryFn: async () => {
      const data = await programmesApi.screen();
      if (data.selected) queryClient.setQueryData(['programmes', 'detail', data.selected.id, data.year], data.selected);
      return data;
    },
  });
  const nodes = useMemo(() => screen.data?.nodes ?? [], [screen.data]);
  const year = pickedYear ?? screen.data?.year ?? new Date().getFullYear();
  // The batches and regulations kept under Setup → Entity Setting.
  const years = useMemo(() => screen.data?.years ?? [], [screen.data]);
  const regulations = useMemo(() => screen.data?.regulations ?? [], [screen.data]);
  const shownYear = forceNew && draftFrom !== null ? draftFrom : year;
  const listYears = useMemo(() => [...new Set([...years, shownYear])].sort((a, b) => b - a), [years, shownYear]);

  const active: Selection | null =
    selection ?? (screen.data?.selected ? { type: 'node', id: screen.data.selected.id } : null);
  const isNew = active?.type === 'new';
  const activeId = active?.type === 'node' ? active.id : null;

  // Selecting another node, or another academic year, is one more call; the first view is already cached.
  const detailQuery = useQuery({
    queryKey: ['programmes', 'detail', activeId, year],
    queryFn: () => programmesApi.detail(activeId as number, year),
    enabled: activeId !== null,
    staleTime: 30_000,
  });
  const detail = activeId === null ? undefined : detailQuery.data;

  // What kind of node is on screen, and where it sits.
  const parentNode = isNew && active.parentId !== null ? nodes.find((n) => n.id === active.parentId) : undefined;
  const kind: ProgrammeKind | null = isNew
    ? parentNode ? (CHILD_KIND[parentNode.kind] ?? 'BRANCH') : 'LEVEL'
    : (detail?.kind ?? null);

  const context = useMemo(() => {
    if (isNew) {
      if (!parentNode) return 'New level';
      const chain: string[] = [];
      for (let n: typeof parentNode | undefined = parentNode; n; n = nodes.find((x) => x.id === n!.parentId)) chain.unshift(n.name);
      return `New ${KIND_LABEL[kind ?? 'BRANCH'].toLowerCase()} under ${chain.join(' › ')}`;
    }
    if (!detail) return undefined;
    const where = `${KIND_LABEL[detail.kind]}${detail.path.length ? ` · under ${detail.path.map((p) => p.name).join(' › ')}` : ''}`;
    if (forceNew) return `${where} · new details from ${year}`;
    if (detail.versionYear === null) return `${where} · starts after ${year}`;
    return detail.versionYear === year ? `${where} · details of ${year}` : `${where} · ${year} follows the details of ${detail.versionYear}`;
  }, [isNew, parentNode, nodes, kind, detail, forceNew, year]);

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
    queryKey: ['programmes', 'detail', newParentId, year],
    queryFn: () => programmesApi.detail(newParentId as number, year),
    enabled: newParentId !== null,
    staleTime: 30_000,
  }).data;

  /**
   * The regulation a new level starts on for a batch: the one the levels already set up for that batch follow (the
   * latest-added level wins), else the newest regulation not later than the batch.
   */
  const levelRegulation = (batch: number): string => {
    const used = nodes
      .filter((n) => n.kind === 'LEVEL')
      .map((n) => n.regulationByYear?.[String(batch)])
      .filter((r): r is number => r !== undefined);
    const regulation = used.at(-1) ?? regulations.filter((r) => r <= batch).sort((a, b) => b - a)[0];
    return regulation === undefined ? '' : String(regulation);
  };

  const initial = useMemo<FormState | null>(() => {
    if (isNew) {
      if (newParentId === null) return { ...emptyForm(), academicYear: String(year), regulationYear: levelRegulation(year) };
      // A new category or branch follows its parent's regulation.
      return parentDetail
        ? { ...emptyForm(), academicYear: String(year), regulationYear: parentDetail.regulationYear === null ? '' : String(parentDetail.regulationYear), config: structuredClone(parentDetail.config) }
        : null;
    }
    if (!detail) return null;
    const form = fromDetail(detail);
    // A new batch starts on the regulation that applied so far (its details are kept); the regulation year can be changed.
    return form;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- levelRegulation only reads nodes and regulations
  }, [isNew, newParentId, parentDetail, detail, year, nodes, regulations]);
  const initialKey = isNew
    ? `new:${active.parentId}:${year}`
    : detail ? `${detail.id}:${detail.year}:${detail.updatedAt}:${forceNew}` : 'none';

  // Reload the form whenever a different node, academic year or freshly saved version arrives.
  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  if (loadedKey !== initialKey && initial) {
    setLoadedKey(initialKey);
    setForm(initial);
  }
  const dirty = initial !== null && (forceNew || JSON.stringify(form) !== JSON.stringify(initial));

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['programmes', 'screen'] });
    setSelection(id === null ? null : { type: 'node', id });
    setForceNew(false);
    setErrors([]);
    setFieldErrors({});
  };
  /**
   * After a year's details were removed: reload the list, and when no record has details for that year any more, move
   * to the nearest earlier batch so the dropdown no longer offers the year that is gone.
   */
  const leaveRemovedYear = async (removed: number) => {
    await queryClient.invalidateQueries({ queryKey: ['programmes', 'screen'] });
    const left = queryClient.getQueryData<{ years: number[] }>(['programmes', 'screen'])?.years ?? [];
    if (left.includes(removed)) return;
    const next = left.filter((y) => y < removed).sort((a, b) => b - a)[0] ?? left[0];
    setDraftFrom(null);
    setPickedYear(next ?? null);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = toPayload(form);
      return isNew
        ? programmesApi.create({ ...payload, parentId: active.parentId } as ProgrammeCreateInput)
        : programmesApi.update(activeId as number, { ...payload, fromYear: year } as ProgrammeUpdateInput);
    },
    onSuccess: (result) => {
      // Other academic years of this record may follow what was just saved, so their cached details are dropped.
      queryClient.removeQueries({ queryKey: ['programmes', 'detail', result.id] });
      queryClient.setQueryData(['programmes', 'detail', result.id, result.year], result);
      setPickedYear(result.year);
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
    mutationFn: () => programmesApi.clone(activeId as number, year),
    onSuccess: (result) => {
      queryClient.setQueryData(['programmes', 'detail', result.id, year], result);
      afterChange(result.id);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const remove = useMutation({
    mutationFn: () => programmesApi.remove(activeId as number, year),
    onSuccess: (result) => {
      queryClient.removeQueries({ queryKey: ['programmes', 'detail', activeId] });
      // A record with other years only loses this year's details and stays selected.
      afterChange(result.deleted ? null : activeId);
      void leaveRemovedYear(year);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const removeYear = useMutation({
    mutationFn: () => programmesApi.removeVersion(activeId as number, year),
    onSuccess: (result) => {
      queryClient.removeQueries({ queryKey: ['programmes', 'detail', result.id] });
      queryClient.setQueryData(['programmes', 'detail', result.id, result.year], result);
      afterChange(result.id);
      setSaved(false);
      void leaveRemovedYear(year);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const [notice, setNotice] = useState('');
  const copyDown = useMutation({
    mutationFn: (id: number) => programmesApi.copyChildren(id, year),
    onSuccess: (result) => {
      queryClient.removeQueries({ queryKey: ['programmes', 'detail'] });
      void queryClient.invalidateQueries({ queryKey: ['programmes', 'screen'] });
      setErrors([]);
      setFieldErrors({});
      setNotice(`${result.created} brought into ${year}${result.skipped ? `, ${result.skipped} already had ${year} details` : ''}.`);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const busy = copyDown.isPending || save.isPending || clone.isPending || remove.isPending || removeYear.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const select = async (id: number) => {
    if (!(await confirmDiscard())) return;
    setSelection({ type: 'node', id });
    setForceNew(false);
    setNotice('');
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const startNew = async (parentId: number | null) => {
    if (!(await confirmDiscard())) return;
    setSelection({ type: 'new', parentId });
    setForceNew(false);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const changeYear = async (next: number) => {
    if (next === year || !(await confirmDiscard())) return;
    setPickedYear(next);
    setForceNew(false);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  /** New Batch: batches are created under Setup → Entity Setting, opened on its Batches list ready for a new one. */
  const openBatches = async () => {
    if (!(await confirmDiscard())) return;
    navigate('/setup/academic-masters?list=batches&new=1&from=programmes-branches');
  };
  const change = (input: FormState) => {
    // A new level moved to another batch takes the regulation the levels of that batch follow.
    const next =
      isNew && newParentId === null && input.academicYear !== form.academicYear && /^\d{4}$/.test(input.academicYear)
        ? { ...input, regulationYear: levelRegulation(Number(input.academicYear)) }
        : input;
    // Editing a field clears its message.
    setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => valueAt(form, k) === valueAt(next, k))));
    setForm(next);
    setSaved(false);
  };
  /**
   * The regulation was edited. On a batch being added, the batch's own year starts a regulation of its own, with empty
   * fees, and an earlier year the record has details for brings that regulation's details in. On a batch already saved
   * only the regulation it follows changes; its own details are kept.
   */
  const changeRegulation = async (value: string) => {
    change({ ...form, regulationYear: value });
    if (!(forceNew || isNew) || value.length !== 4 || activeId === null) return;
    if (value === form.academicYear) {
      change({ ...form, regulationYear: value, config: { ...structuredClone(form.config), fees: emptyForm().config.fees } });
    } else if (detail?.versionYears.includes(Number(value))) {
      const regulation = await programmesApi.detail(activeId, Number(value));
      change({ ...form, regulationYear: value, config: structuredClone(regulation.config) });
    }
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
  const ownVersion = !isNew && detail !== undefined && detail.versionYear === year;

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
              disabled={busy || !can('academic-masters', 'FULL')}
              onClick={() => void openBatches()}
              className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50"
              title={can('academic-masters', 'FULL') ? 'Add a batch under Setup → Entity Setting' : 'You do not have access to Setup → Entity Setting'}
            >
              New Batch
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
          years={listYears}
          year={shownYear}
          onYear={changeYear}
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
                <button type="button" disabled={busy} onClick={() => clone.mutate()} className={`${btn} border-line bg-surface text-fg`} title="Copy this into this batch only, with this batch's details (not what is under it)">
                  Clone
                </button>
                <button
                  type="button"
                  disabled={busy || !ownVersion || (detail?.versionYears.length ?? 0) < 2}
                  onClick={() => void askConfirm(`Remove the ${year} regulation? The ${year} details of this record and of everything under it are deleted (a category or branch that exists only from ${year} is deleted too). ${year} will then follow the previous year's details. Students and subjects are not deleted.`, { danger: true }).then((ok) => ok && removeYear.mutate())}
                  className={`${btn} border-line bg-surface text-fg`}
                  title={ownVersion ? `Remove the details set for ${year}` : `${year} has no details of its own`}
                >
                  Remove {year}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void askConfirm(
                    (detail?.versionYear ?? year) === year && (detail?.versionYears.length ?? 0) > 1
                      ? `Remove "${detail?.name}" from ${year}? Its details for other academic years are kept.`
                      : `Delete "${detail?.name}" with the details of every academic year? This cannot be undone.`,
                    { danger: true },
                  ).then((ok) => ok && remove.mutate())}
                  className={`${btn} border-line bg-surface text-bad`}
                >
                  Delete
                </button>
              </>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => { setForceNew(false); change(initial); setFieldErrors({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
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
          <ProgrammeForm
            key={initialKey}
            kind={kind}
            context={context}
            parentLabel={parentLabel}
            form={form}
            regulationEditable
            onRegulation={(v) => void changeRegulation(v)}
            batches={years}
            regulations={regulations}
            onChange={change}
          />
        </fieldset>
      )}
    </MasterDetail>
  );
}
