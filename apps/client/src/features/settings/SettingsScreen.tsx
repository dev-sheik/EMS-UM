import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SETTING_GROUPS,
  groupFields,
  type CycleRow,
  type RateRow,
  type SettingGroup,
  type SettingsScope,
  type SettingsScreenResponse,
  type SettingValue,
} from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { splitErrors } from '../../lib/errors';
import { settingsApi } from './api';
import { CyclesPanel } from './CyclesPanel';
import { FormFields } from './FormFields';
import { RatesPanel } from './RatesPanel';
import { askConfirm } from '../../lib/confirm';

const pickValues = (group: SettingGroup, values: Record<string, SettingValue>) =>
  Object.fromEntries(groupFields(group).map((f) => [f.key, values[f.key] ?? null]));

/**
 * One screen for a whole settings area: the groups are listed on the left and the selected
 * group is shown on the right. Forms are drawn from the definitions in @ems/shared.
 */
export function SettingsScreen({ scope }: { scope: SettingsScope }) {
  const groups = SETTING_GROUPS[scope];
  const api = settingsApi(scope);
  const queryClient = useQueryClient();
  const queryKey = ['settings', scope];

  // One call for the first view: every group's values plus the rates or cycles.
  const screen = useQuery({ queryKey, queryFn: api.screen });
  const data = screen.data;

  const [groupId, setGroupId] = useState(groups[0]!.id);
  const group = groups.find((g) => g.id === groupId) ?? groups[0]!;
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the setting they belong to, by setting key. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  // The editable copy is reloaded when the group changes or fresh data arrives.
  const [draft, setDraft] = useState<Record<string, SettingValue>>({});
  const [rateDraft, setRateDraft] = useState<RateRow[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const dataKey = `${group.id}:${screen.dataUpdatedAt}`;
  if (data && loadedKey !== dataKey) {
    setLoadedKey(dataKey);
    setDraft(pickValues(group, data.values));
    setRateDraft(data.rates ?? []);
  }

  const initialValues = data ? pickValues(group, data.values) : {};
  const dirty =
    !!data &&
    (group.kind === 'form'
      ? JSON.stringify(draft) !== JSON.stringify(initialValues)
      : group.kind === 'rates' && JSON.stringify(rateDraft) !== JSON.stringify(data.rates ?? []));

  const update = (change: (old: SettingsScreenResponse) => SettingsScreenResponse) =>
    queryClient.setQueryData<SettingsScreenResponse>(queryKey, (old) => (old ? change(old) : old));

  const save = useMutation({
    mutationFn: async () => {
      if (group.kind === 'rates') return { rates: await api.saveRates(rateDraft) };
      return { values: await api.saveGroup(group.id, draft) };
    },
    onSuccess: (result) => {
      update((old) => ({
        ...old,
        values: 'values' in result ? { ...old.values, ...result.values } : old.values,
        rates: 'rates' in result ? result.rates : old.rates,
      }));
      setErrors([]);
      setFieldErrors({});
      setSaved(true);
    },
    onError: (error) => {
      // The server names a setting as "values.<key>"; the rates table has no fields of its own to show them by.
      const prefix = 'values.';
      const split = splitErrors(error, group.kind === 'form' ? groupFields(group).map((f) => prefix + f.key) : []);
      setFieldErrors(Object.fromEntries(Object.entries(split.fields).map(([key, message]) => [key.slice(prefix.length), message])));
      setErrors(split.general);
    },
  });

  const choose = async (id: string) => {
    if (id === groupId) return;
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setGroupId(id);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };

  const list = (
    <ul className="pb-1.5">
      {groups.map((g) => (
        <li key={g.id}>
          <button
            type="button"
            onClick={() => choose(g.id)}
            aria-current={g.id === group.id}
            className="block w-full border-b border-l-[3px] border-b-line border-l-transparent px-3 py-2 text-left hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
          >
            <b className="block font-semibold">{g.name}</b>
            <span className="text-[12.5px] text-muted">{g.sub}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const editable = group.kind !== 'cycles';

  return (
    <MasterDetail
      storageKey={`settings-${scope}`}
      listTitle="Settings"
      list={list}
      detailTitle={group.name}
      detailStatus={status}
      detailActions={
        editable ? (
          <>
            <button
              type="button"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setLoadedKey('');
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
        ) : undefined
      }
    >
      {errors.length > 0 && (
        <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>These settings could not be saved.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {!data ? (
        <p className="p-4 text-muted">{screen.isError ? 'Could not load the settings.' : 'Loading…'}</p>
      ) : group.kind === 'rates' ? (
        <RatesPanel
          rates={rateDraft}
          onChange={(rates) => {
            setRateDraft(rates);
            setSaved(false);
          }}
        />
      ) : group.kind === 'cycles' ? (
        <CyclesPanel cycles={data.cycles ?? []} onChange={(cycles: CycleRow[]) => update((old) => ({ ...old, cycles }))} />
      ) : (
        <FormFields
          group={group}
          draft={draft}
          errors={fieldErrors}
          onChange={(key, value) => {
            setFieldErrors(({ [key]: _gone, ...rest }) => rest);
            setDraft({ ...draft, [key]: value });
            setSaved(false);
          }}
        />
      )}
    </MasterDetail>
  );
}
