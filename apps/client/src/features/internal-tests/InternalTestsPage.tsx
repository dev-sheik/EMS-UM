import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TEST_PAPER_KINDS,
  emptyInternalTest,
  type InternalTestCreateInput,
  type InternalTestFields,
  type InternalTestRecord,
  type InternalTestsScreen,
  type InternalTestUpdateInput,
} from '@ems/shared';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';
import { askConfirm } from '../../lib/confirm';

type Selection = { type: 'test'; id: number } | { type: 'new' };
type MarkKey = Extract<keyof InternalTestFields, `${string}TestMax` | `${string}TqaMax` | `${string}HoursMark` | 'attendancePrescribedHours'>;

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5 disabled:bg-surface-2 disabled:opacity-50';
const queryKey = ['internal-tests'];
/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set<string>([
  'code',
  'name',
  ...TEST_PAPER_KINDS.flatMap((k) => [`${k.key}TestMax`, `${k.key}TqaMax`, `${k.key}HoursMark`]),
  'attendanceClosureDate',
  'attendancePrescribedHours',
  'generalCode',
  'generalName',
]);

const testsApi = {
  screen: async () => (await api.get<InternalTestsScreen>('/internal-tests/screen')).data,
  create: async (body: InternalTestCreateInput) => (await api.post<InternalTestRecord>('/internal-tests', body)).data,
  update: async (id: number, body: InternalTestUpdateInput) => (await api.put<InternalTestRecord>(`/internal-tests/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/internal-tests/${id}`);
  },
};

const asFields = (r: InternalTestRecord): InternalTestFields => {
  const fields: Partial<InternalTestRecord> = { ...r };
  delete fields.id;
  delete fields.levelId;
  delete fields.updatedAt;
  return fields as InternalTestFields;
};
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));
const tick = (on: boolean) => (on ? '✓' : '');

/** Internal tests (CIA, model test, ...) per programme category. Every test arrives in one call. */
export default function InternalTestsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('internal-test-settings', 'FULL');

  const [levelChoice, setLevelChoice] = useState<number | null>(null);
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

  const screen = useQuery({ queryKey, queryFn: testsApi.screen });
  const levels = useMemo(() => screen.data?.levels ?? [], [screen.data]);
  const levelId = levelChoice ?? levels[0]?.id ?? null;
  const tests = useMemo(() => (screen.data?.tests ?? []).filter((t) => t.levelId === levelId), [screen.data, levelId]);

  const active: Selection | null = selection ?? (tests[0] ? { type: 'test', id: tests[0].id } : null);
  const isNew = active?.type === 'new';
  const record = active?.type === 'test' ? tests.find((t) => t.id === active.id) : undefined;

  const initial = useMemo<InternalTestFields | null>(() => (isNew ? emptyInternalTest() : record ? asFields(record) : null), [isNew, record]);
  const initialKey = isNew ? `new:${levelId}` : record ? `${record.id}:${record.updatedAt}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<InternalTestFields>(emptyInternalTest);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey });
    setSelection(id === null ? null : { type: 'test', id });
    setErrors([]);
    setFieldErrors({});
  };
  const save = useMutation({
    mutationFn: () =>
      isNew ? testsApi.create({ ...form, levelId: levelId as number } as InternalTestCreateInput) : testsApi.update((record as InternalTestRecord).id, form as InternalTestUpdateInput),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => testsApi.remove((record as InternalTestRecord).id),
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
  const change = (next: Partial<InternalTestFields>) => {
    setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => !(k in next))));
    setForm({ ...form, ...next });
    setSaved(false);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  let emptyText = 'Choose a test on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (levels.length === 0) emptyText = 'There are no programme categories yet. Add a level under Programmes & Branches first.';
  else if (tests.length === 0) emptyText = canEdit ? 'No internal tests here yet. Use "New test" to add the first one.' : 'No internal tests here yet.';

  const markInput = (key: MarkKey, label: string, enabled: boolean) => (
    <>
      <input
        aria-label={label}
        type="number"
        min={0}
        className={inputCls}
        disabled={!enabled}
        value={form[key] ?? ''}
        aria-invalid={fieldErrors[key] ? true : undefined}
        onChange={(e) => change({ [key]: toNumber(e.target.value) })}
      />
      <FieldError message={fieldErrors[key]} />
    </>
  );

  return (
    <MasterDetail
      storageKey="internal-test-settings"
      listTitle="Internal tests"
      listCount={tests.length}
      listActions={
        canEdit &&
        levelId !== null && (
          <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
            New test
          </button>
        )
      }
      list={
        <>
          <div className="border-b border-line p-2">
            <label htmlFor="it-level" className="mb-0.5 block text-xs text-muted">Programme category</label>
            <select
              id="it-level"
              className="w-full rounded border border-line bg-surface px-2 py-1.5"
              value={levelId ?? ''}
              onChange={(e) => {
                const value = Number(e.target.value);
                void confirmDiscard().then((ok) => ok && (setLevelChoice(value), reset(null)));
              }}
            >
              {levels.length === 0 && <option value="">No categories yet</option>}
              {levels.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Test code</th>
                  <th className="px-2 py-1.5 font-bold">Test name</th>
                  <th className="px-2 py-1.5 text-center font-bold">Mark</th>
                  <th className="px-2 py-1.5 text-center font-bold">TQA</th>
                  <th className="px-2 py-1.5 text-center font-bold">ATT</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr
                    key={t.id}
                    aria-current={record?.id === t.id}
                    onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'test', id: t.id }))}
                    className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                  >
                    <td className="px-2 py-1.5 font-mono text-xs">
                      <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'test', id: t.id }))} className="text-left">{t.code}</button>
                    </td>
                    <td className="px-2 py-1.5">{t.name}</td>
                    <td className="px-2 py-1.5 text-center">{tick(t.hasMark)}</td>
                    <td className="px-2 py-1.5 text-center">{tick(t.hasTqa)}</td>
                    <td className="px-2 py-1.5 text-center">{tick(t.hasAttendance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tests.length === 0 && <p className="p-3 text-muted">{screen.isLoading ? 'Loading…' : 'No tests yet.'}</p>}
          </div>
        </>
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Dashboard"
      detailStatus={status}
      detailActions={
        canEdit && initial ? (
          <>
            {!isNew && (
              <button type="button" disabled={busy} onClick={() => void askConfirm(`Delete "${record?.name}"? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())} className={`${btn} border-line bg-surface text-bad`}>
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
          <SectionBar aside={levels.find((l) => l.id === levelId)?.name}>Test configuration</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <div>
              <label htmlFor="it-code" className="mb-0.5 block text-xs text-muted">Test code</label>
              <input id="it-code" className={inputCls} maxLength={20} value={form.code} aria-invalid={fieldErrors.code ? true : undefined} onChange={(e) => change({ code: e.target.value })} />
              <FieldError message={fieldErrors.code} />
            </div>
            <div>
              <label htmlFor="it-name" className="mb-0.5 block text-xs text-muted">Test name</label>
              <input id="it-name" className={inputCls} maxLength={80} value={form.name} aria-invalid={fieldErrors.name ? true : undefined} onChange={(e) => change({ name: e.target.value })} />
              <FieldError message={fieldErrors.name} />
            </div>
            <fieldset>
              <legend className="mb-0.5 text-xs text-muted">Components</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1 py-1.5">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.hasMark} onChange={(e) => change({ hasMark: e.target.checked })} />Mark</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.hasTqa} onChange={(e) => change({ hasTqa: e.target.checked })} />TQA</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.hasAttendance} onChange={(e) => change({ hasAttendance: e.target.checked })} />Attendance</label>
              </div>
            </fieldset>
          </div>

          <SectionBar aside="Marks fields follow the ticked components">Assessment configuration</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            <table className="w-full min-w-[480px] border-collapse">
              <thead>
                <tr className="text-left text-xs text-fg">
                  <th className="px-2 py-1 font-bold" />
                  {TEST_PAPER_KINDS.map((k) => (
                    <th key={k.key} className="px-2 py-1 font-bold">{k.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="px-2 py-1 text-left font-bold">Maximum test mark</th>
                  {TEST_PAPER_KINDS.map((k) => (
                    <td key={k.key} className="px-2 py-1">{markInput(`${k.key}TestMax`, `${k.label} maximum test mark`, form.hasMark)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="px-2 py-1 text-left font-bold">Maximum TQA mark</th>
                  {TEST_PAPER_KINDS.map((k) => (
                    <td key={k.key} className="px-2 py-1">{markInput(`${k.key}TqaMax`, `${k.label} maximum TQA mark`, form.hasTqa)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="px-2 py-1 text-left font-bold">Maximum hours / mark</th>
                  {TEST_PAPER_KINDS.map((k) => (
                    <td key={k.key} className="px-2 py-1">{markInput(`${k.key}HoursMark`, `${k.label} maximum hours per mark`, true)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <SectionBar>Attendance configuration</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <div>
              <label htmlFor="it-closure" className="mb-0.5 block text-xs text-muted">Default attendance closure date</label>
              <input id="it-closure" type="date" className={inputCls} disabled={!form.hasAttendance} value={form.attendanceClosureDate} aria-invalid={fieldErrors.attendanceClosureDate ? true : undefined} onChange={(e) => change({ attendanceClosureDate: e.target.value })} />
              <FieldError message={fieldErrors.attendanceClosureDate} />
            </div>
            <div>
              <label htmlFor="it-hours" className="mb-0.5 block text-xs text-muted">Attendance prescribed hours</label>
              <input id="it-hours" type="number" min={0} className={inputCls} disabled={!form.hasAttendance} value={form.attendancePrescribedHours ?? ''} aria-invalid={fieldErrors.attendancePrescribedHours ? true : undefined} onChange={(e) => change({ attendancePrescribedHours: toNumber(e.target.value) })} />
              <FieldError message={fieldErrors.attendancePrescribedHours} />
            </div>
          </div>

          <SectionBar>General information</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <div>
              <label htmlFor="it-gcode" className="mb-0.5 block text-xs text-muted">General code</label>
              <input id="it-gcode" className={inputCls} maxLength={20} value={form.generalCode} aria-invalid={fieldErrors.generalCode ? true : undefined} onChange={(e) => change({ generalCode: e.target.value })} />
              <FieldError message={fieldErrors.generalCode} />
            </div>
            <div>
              <label htmlFor="it-gname" className="mb-0.5 block text-xs text-muted">General name</label>
              <input id="it-gname" className={inputCls} maxLength={80} value={form.generalName} aria-invalid={fieldErrors.generalName ? true : undefined} onChange={(e) => change({ generalName: e.target.value })} />
              <FieldError message={fieldErrors.generalName} />
            </div>
          </div>
        </fieldset>
      )}
    </MasterDetail>
  );
}
