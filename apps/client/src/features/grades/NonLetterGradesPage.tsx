import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NonLetterGradeInput, NonLetterGradeRecord } from '@ems/shared';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';

type Selection = { type: 'class'; id: number } | { type: 'new' };

const blank: NonLetterGradeInput = { code: '', description: '', isPass: false, isReappear: false };
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const queryKey = ['non-letter-grades'];
/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['code', 'description', 'isReappear']);

const gradesApi = {
  list: async () => (await api.get<NonLetterGradeRecord[]>('/non-letter-grades')).data,
  create: async (body: NonLetterGradeInput) => (await api.post<NonLetterGradeRecord>('/non-letter-grades', body)).data,
  update: async (id: number, body: NonLetterGradeInput) => (await api.put<NonLetterGradeRecord>(`/non-letter-grades/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/non-letter-grades/${id}`);
  },
};

const resultOf = (c: Pick<NonLetterGradeInput, 'isPass' | 'isReappear'>) => (c.isPass ? 'PASS' : c.isReappear ? 'RE-APPEAR' : 'FAIL');

/** Non-letter grade classes (ECA classifications). The whole list arrives in one call. */
export default function NonLetterGradesPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('non-letter-grades', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const showError = (error: unknown) => {
    const { fields, general } = splitErrors(error, FIELD_KEYS);
    setFieldErrors(fields);
    setErrors(general);
  };
  const [saved, setSaved] = useState(false);

  const classes = useQuery({ queryKey, queryFn: gradesApi.list });
  const list = useMemo(() => classes.data ?? [], [classes.data]);

  const active: Selection | null = selection ?? (list[0] ? { type: 'class', id: list[0].id } : null);
  const isNew = active?.type === 'new';
  const record = active?.type === 'class' ? list.find((c) => c.id === active.id) : undefined;

  const initial = useMemo<NonLetterGradeInput | null>(() => {
    if (isNew) return blank;
    return record ? { code: record.code, description: record.description, isPass: record.isPass, isReappear: record.isReappear } : null;
  }, [isNew, record]);
  const initialKey = isNew ? 'new' : record ? `${record.id}:${record.code}:${record.description}:${record.isPass}:${record.isReappear}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<NonLetterGradeInput>(blank);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey });
    setSelection(id === null ? null : { type: 'class', id });
    setErrors([]);
    setFieldErrors({});
  };
  const save = useMutation({
    mutationFn: () => (isNew ? gradesApi.create(form) : gradesApi.update((record as NonLetterGradeRecord).id, form)),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => gradesApi.remove((record as NonLetterGradeRecord).id),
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
  const change = (next: NonLetterGradeInput) => {
    // Editing a field (or the result ticks, which its rule depends on) clears its message.
    setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => form[k as keyof NonLetterGradeInput] === next[k as keyof NonLetterGradeInput] && !(k === 'isReappear' && form.isPass !== next.isPass))));
    setForm(next);
    setSaved(false);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  let emptyText = 'Choose a classification on the left.';
  if (classes.isError) emptyText = 'Could not load this screen.';
  else if (classes.isLoading) emptyText = 'Loading…';
  else if (list.length === 0) emptyText = canEdit ? 'Nothing is set up yet. Use "New classification" to add the first one.' : 'Nothing is set up yet.';

  return (
    <MasterDetail
      storageKey="non-letter-grades"
      listTitle="ECA classifications"
      listCount={list.length}
      listActions={
        canEdit && (
          <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
            New classification
          </button>
        )
      }
      list={
        <div className="">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-3 py-1.5 font-bold">Code</th>
                <th className="px-3 py-1.5 font-bold">Description</th>
                <th className="px-3 py-1.5 font-bold">Result</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr
                  key={c.id}
                  aria-current={record?.id === c.id}
                  onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'class', id: c.id }))}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-3 py-1.5 font-mono text-xs">
                    <button type="button" className="text-left">{c.code}</button>
                  </td>
                  <td className="px-3 py-1.5">{c.description}</td>
                  <td className="px-3 py-1.5">{resultOf(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="p-3 text-muted">{classes.isLoading ? 'Loading…' : 'No classifications yet.'}</p>}
        </div>
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Dashboard"
      detailStatus={status}
      detailActions={
        canEdit && initial ? (
          <>
            {!isNew && (
              <button type="button" disabled={busy} onClick={() => void askConfirm(`Delete "${record?.description}"? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())} className={`${btn} border-line bg-surface text-bad`}>
                Delete
              </button>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => { setForm(initial); setFieldErrors({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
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
          <SectionBar>Classification</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <div>
              <label htmlFor="nl-code" className="mb-0.5 block text-xs text-muted">Code</label>
              <input id="nl-code" className={inputCls} maxLength={10} value={form.code} aria-invalid={fieldErrors.code ? true : undefined} onChange={(e) => change({ ...form, code: e.target.value })} />
              <FieldError message={fieldErrors.code} />
            </div>
            <div>
              <label htmlFor="nl-description" className="mb-0.5 block text-xs text-muted">Description</label>
              <input id="nl-description" className={inputCls} maxLength={60} value={form.description} aria-invalid={fieldErrors.description ? true : undefined} onChange={(e) => change({ ...form, description: e.target.value })} />
              <FieldError message={fieldErrors.description} />
            </div>
            <fieldset>
              <legend className="mb-0.5 text-xs text-muted">Result</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1 py-1.5">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.isPass} onChange={(e) => change({ ...form, isPass: e.target.checked, isReappear: e.target.checked ? false : form.isReappear })} />
                  PASS
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.isReappear} onChange={(e) => change({ ...form, isReappear: e.target.checked, isPass: e.target.checked ? false : form.isPass })} />
                  RE-APPEAR
                </label>
              </div>
              <FieldError message={fieldErrors.isReappear} />
            </fieldset>
          </div>
        </fieldset>
      )}
    </MasterDetail>
  );
}
