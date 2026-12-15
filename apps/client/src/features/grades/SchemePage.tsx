import { Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AmountInput } from '../../components/AmountInput';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';
import type { ModuleKey } from '@ems/shared';

type Band = Record<string, number | string | null>;

export interface SchemeRecord {
  id: number;
  effectiveFrom: number;
  bands: Band[];
  updatedAt: string;
}

export interface BandColumn {
  key: string;
  label: string;
  kind: 'number' | 'decimal' | 'text';
  step?: string;
  width?: string;
}

interface SchemeApi {
  list: () => Promise<SchemeRecord[]>;
  create: (body: { effectiveFrom: number | null; bands: Band[] }) => Promise<SchemeRecord>;
  update: (id: number, body: { effectiveFrom: number | null; bands: Band[] }) => Promise<SchemeRecord>;
  remove: (id: number) => Promise<void>;
}

interface Props {
  module: ModuleKey;
  title: string;
  /** For example "grade range". */
  rangeNoun: string;
  hint: string;
  api: SchemeApi;
  columns: BandColumn[];
  emptyBand: () => Band;
}

interface Draft {
  effectiveFrom: number | null;
  bands: Band[];
}

type Selection = { type: 'scheme'; id: number } | { type: 'new' };

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

/**
 * Shared screen for schemes that apply from a batch onwards: the batches on the left, and on
 * the right the batch year with an editable table of ranges. All batches arrive in one call.
 */
export function SchemePage({ module, title, rangeNoun, hint, api, columns, emptyBand }: Readonly<Props>) {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can(module, 'FULL');
  const queryKey = ['scheme', module];

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name ("effectiveFrom", "bands", "bands.2", "bands.2.grade"). */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const showError = (error: unknown) => {
    const keys = ['effectiveFrom', 'bands', ...draft.bands.flatMap((_, i) => [`bands.${i}`, ...columns.map((c) => `bands.${i}.${c.key}`)])];
    const { fields, general } = splitErrors(error, keys);
    setFieldErrors(fields);
    setErrors(general);
  };
  const clearFields = (match: (key: string) => boolean) => setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => !match(k))));
  const [saved, setSaved] = useState(false);

  const schemes = useQuery({ queryKey, queryFn: api.list });
  const list = useMemo(() => schemes.data ?? [], [schemes.data]);

  const active: Selection | null = selection ?? (list[0] ? { type: 'scheme', id: list[0].id } : null);
  const isNew = active?.type === 'new';
  const record = active?.type === 'scheme' ? list.find((s) => s.id === active.id) : undefined;

  // A new batch starts from a copy of the latest one, so only the differences need typing.
  const initial = useMemo<Draft | null>(() => {
    if (isNew) return { effectiveFrom: null, bands: (list[0]?.bands ?? [emptyBand()]).map((b) => ({ ...b })) };
    return record ? { effectiveFrom: record.effectiveFrom, bands: record.bands } : null;
  }, [isNew, record, list, emptyBand]);
  const initialKey = isNew ? 'new' : record ? `${record.id}:${record.updatedAt}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [draft, setDraft] = useState<Draft>({ effectiveFrom: null, bands: [] });
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setDraft(initial);
  }
  const dirty = initial !== null && JSON.stringify(draft) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey });
    setSelection(id === null ? null : { type: 'scheme', id });
    setErrors([]);
    setFieldErrors({});
  };

  const save = useMutation({
    mutationFn: () => (isNew ? api.create(draft) : api.update((record as SchemeRecord).id, draft)),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => api.remove((record as SchemeRecord).id),
    onSuccess: () => afterChange(null),
    onError: showError,
  });
  const busy = save.isPending || remove.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const reset = (next: Selection | null) => {
    setSelection(next);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };

  const setBand = (index: number, key: string, value: number | string | null) => {
    clearFields((k) => k === `bands.${index}` || k.startsWith(`bands.${index}.`));
    setDraft({ ...draft, bands: draft.bands.map((b, i) => (i === index ? { ...b, [key]: value } : b)) });
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  let emptyText = `Choose a batch on the left.`;
  if (schemes.isError) emptyText = 'Could not load this screen.';
  else if (schemes.isLoading) emptyText = 'Loading…';
  else if (list.length === 0) emptyText = canEdit ? 'Nothing is set up yet. Use "New batch" to add the first scheme.' : 'Nothing is set up yet.';

  return (
    <MasterDetail
      storageKey={module}
      listTitle={title}
      listCount={list.length}
      listActions={
        canEdit && (
          <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
            New batch
          </button>
        )
      }
      list={
        <div className="">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-3 py-1.5 font-bold">With effect from</th>
                <th className="px-3 py-1.5 text-right font-bold">Ranges</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr
                  key={s.id}
                  aria-current={record?.id === s.id}
                  onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'scheme', id: s.id }))}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-3 py-2">
                    <button type="button" className="text-left font-medium">
                      {s.effectiveFrom} batch onwards
                    </button>
                  </td>
                  <td className="px-3 py-2 text-right">{s.bands.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="p-3 text-muted">{schemes.isLoading ? 'Loading…' : 'No batches yet.'}</p>}
        </div>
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
                onClick={() => void askConfirm(`Delete the scheme for the ${record?.effectiveFrom} batch? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())}
                className={`${btn} border-line bg-surface text-bad`}
              >
                Delete
              </button>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => { setDraft(initial); setFieldErrors({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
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
        <fieldset disabled={!canEdit} className="contents">
          <SectionBar aside={isNew ? 'Copied from the latest batch: change what differs' : undefined}>Batch</SectionBar>
          <div className="px-3.5 py-3">
            <label htmlFor="scheme-from" className="mb-0.5 block text-xs text-muted">With effect from (batch year)</label>
            <input
              id="scheme-from"
              type="number"
              className={`${inputCls} max-w-48`}
              value={draft.effectiveFrom ?? ''}
              aria-invalid={fieldErrors.effectiveFrom ? true : undefined}
              onChange={(e) => {
                clearFields((k) => k === 'effectiveFrom');
                setDraft({ ...draft, effectiveFrom: toNumber(e.target.value) });
                setSaved(false);
              }}
            />
            <FieldError message={fieldErrors.effectiveFrom} />
          </div>

          <SectionBar aside={hint}>{`${title} ranges`}</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr className="text-left text-xs text-fg">
                  {columns.map((c) => (
                    <th key={c.key} className="px-2 py-1 font-bold">{c.label}</th>
                  ))}
                  <th className="w-10 px-2 py-1" />
                </tr>
              </thead>
              <tbody>
                {draft.bands.map((band, i) => (
                  <Fragment key={i}>
                  <tr>
                    {columns.map((c) => (
                      <td key={c.key} className="px-2 py-1">
                        {c.kind === 'decimal' ? (
                          <AmountInput
                            aria-label={`${c.label}, ${rangeNoun} ${i + 1}`}
                            decimals={2}
                            className={`${inputCls} ${c.width ?? ''}`}
                            aria-invalid={fieldErrors[`bands.${i}.${c.key}`] ? true : undefined}
                            value={typeof band[c.key] === 'number' ? (band[c.key] as number) : null}
                            onChange={(v) => {
                              setBand(i, c.key, v);
                              setSaved(false);
                            }}
                          />
                        ) : (
                          <input
                            aria-label={`${c.label}, ${rangeNoun} ${i + 1}`}
                            className={`${inputCls} ${c.width ?? ''}`}
                            aria-invalid={fieldErrors[`bands.${i}.${c.key}`] ? true : undefined}
                            value={band[c.key] ?? ''}
                            onChange={(e) => {
                              setBand(i, c.key, e.target.value);
                              setSaved(false);
                            }}
                          />
                        )}
                        <FieldError message={fieldErrors[`bands.${i}.${c.key}`]} />
                      </td>
                    ))}
                    <td className="px-2 py-1">
                      <button
                        type="button"
                        aria-label={`Remove ${rangeNoun} ${i + 1}`}
                        title={`Remove this ${rangeNoun}`}
                        onClick={() => {
                          clearFields((k) => k === 'bands' || k.startsWith('bands.'));
                          setDraft({ ...draft, bands: draft.bands.filter((_, j) => j !== i) });
                          setSaved(false);
                        }}
                        className="inline-flex size-7 items-center justify-center rounded border border-line bg-surface text-sm font-semibold text-bad"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                  {fieldErrors[`bands.${i}`] && (
                    <tr>
                      <td colSpan={columns.length + 1} className="px-2 pb-1"><FieldError message={fieldErrors[`bands.${i}`]} /></td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {draft.bands.length === 0 && <p className="py-1 text-[13px] text-muted">{`No ${rangeNoun}s yet.`}</p>}
            <FieldError message={fieldErrors.bands} />
            <button
              type="button"
              aria-label={`Add a ${rangeNoun}`}
              title={`Add a ${rangeNoun}`}
              onClick={() => {
                clearFields((k) => k === 'bands');
                setDraft({ ...draft, bands: [...draft.bands, emptyBand()] });
                setSaved(false);
              }}
              className="mt-2 inline-flex size-7 items-center justify-center rounded border border-brand bg-brand text-sm font-semibold text-brand-fg"
            >
              +
            </button>
          </div>
        </fieldset>
      )}
    </MasterDetail>
  );
}
