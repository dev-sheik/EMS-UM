import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SETTING_GROUPS,
  groupFields,
  type CurrentExam,
  type RateRow,
  type SettingGroup,
  type SettingsScope,
  type SettingsScreenResponse,
  type SettingValue,
} from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { errorLines } from '../../lib/errors';
import { settingsApi } from './api';
import { CurrentExamPanel } from './CurrentExamPanel';
import { FormFields } from './FormFields';
import { RatesPanel } from './RatesPanel';

const NEW_EXAM: CurrentExam = {
  name: 'END SEMESTER',
  year: new Date().getFullYear(),
  semester: 'ODD',
  term: 'END_SEMESTER',
};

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

  // One call for the first view: every group's values plus the rates or the current exam.
  const screen = useQuery({ queryKey, queryFn: api.screen });
  const data = screen.data;

  const [groupId, setGroupId] = useState(groups[0]!.id);
  const group = groups.find((g) => g.id === groupId) ?? groups[0]!;
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  // The editable copy is reloaded when the group changes or fresh data arrives.
  const [draft, setDraft] = useState<Record<string, SettingValue>>({});
  const [rateDraft, setRateDraft] = useState<RateRow[]>([]);
  const [examDraft, setExamDraft] = useState<CurrentExam>(NEW_EXAM);
  const [loadedKey, setLoadedKey] = useState('');
  const dataKey = `${group.id}:${screen.dataUpdatedAt}`;
  if (data && loadedKey !== dataKey) {
    setLoadedKey(dataKey);
    setDraft(pickValues(group, data.values));
    setRateDraft(data.rates ?? []);
    setExamDraft(data.currentExam ?? NEW_EXAM);
  }

  const initialValues = data ? pickValues(group, data.values) : {};
  const dirty =
    !!data &&
    (group.kind === 'form'
      ? JSON.stringify(draft) !== JSON.stringify(initialValues)
      : group.kind === 'rates'
        ? JSON.stringify(rateDraft) !== JSON.stringify(data.rates ?? [])
        : JSON.stringify(examDraft) !== JSON.stringify(data.currentExam ?? NEW_EXAM));
  // Before any exam has been set, the starting values can be saved as they are.
  const canSave = dirty || (group.kind === 'currentExam' && !!data && !data.currentExam);

  const update = (change: (old: SettingsScreenResponse) => SettingsScreenResponse) =>
    queryClient.setQueryData<SettingsScreenResponse>(queryKey, (old) => (old ? change(old) : old));

  const save = useMutation({
    mutationFn: async () => {
      if (group.kind === 'rates') return { rates: await api.saveRates(rateDraft) };
      if (group.kind === 'currentExam') return { currentExam: await api.saveCurrentExam(examDraft) };
      return { values: await api.saveGroup(group.id, draft) };
    },
    onSuccess: (result) => {
      update((old) => ({
        ...old,
        values: 'values' in result ? { ...old.values, ...result.values } : old.values,
        rates: 'rates' in result ? result.rates : old.rates,
        currentExam: 'currentExam' in result ? result.currentExam : old.currentExam,
      }));
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  const choose = (id: string) => {
    if (id === groupId) return;
    if (dirty && !window.confirm('Discard your unsaved changes?')) return;
    setGroupId(id);
    setErrors([]);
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

  return (
    <MasterDetail
      storageKey={`settings-${scope}`}
      listTitle="Settings"
      list={list}
      detailTitle={group.name}
      detailStatus={status}
      detailActions={
        (
          <>
            <button
              type="button"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setLoadedKey('');
                setErrors([]);
              }}
              className="rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave || save.isPending}
              onClick={() => save.mutate()}
              className="rounded border border-brand bg-brand px-3 py-1 text-xs font-medium text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface"
            >
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </>
        )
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
      ) : group.kind === 'currentExam' ? (
        <CurrentExamPanel
          exam={examDraft}
          onChange={(exam) => {
            setExamDraft(exam);
            setSaved(false);
          }}
        />
      ) : (
        <FormFields
          group={group}
          draft={draft}
          onChange={(key, value) => {
            setDraft({ ...draft, [key]: value });
            setSaved(false);
          }}
        />
      )}
    </MasterDetail>
  );
}
