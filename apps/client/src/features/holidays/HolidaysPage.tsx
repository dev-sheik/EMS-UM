import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PERIODS, PERIOD_LABEL, hoursLabel, type HolidayInput, type HolidayRecord, type HolidaysList } from '@ems/shared';
import { ActionMenu } from '../../components/ActionMenu';
import type { RailAction } from '../../components/ActionRail';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';
import { printHolidays } from './printHolidays';

type Selection = { type: 'holiday'; id: number } | { type: 'new' };

const blank: HolidayInput = { date: '', nature: '', isFullDay: true, periods: [] };
/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['date', 'nature', 'periods']);
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

const holidaysApi = {
  list: async (year: number) => (await api.get<HolidaysList>('/holidays', { params: { year } })).data,
  create: async (body: HolidayInput) => (await api.post<HolidayRecord>('/holidays', body)).data,
  update: async (id: number, body: HolidayInput) => (await api.put<HolidayRecord>(`/holidays/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/holidays/${id}`);
  },
  addSundays: async (year: number) => (await api.post<HolidaysList>('/holidays/sundays', { year })).data,
};

const displayDate = (iso: string) => iso.split('-').reverse().join('-');

/** Holidays of one year: a whole day, or only some periods of it. */
export default function HolidaysPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('holidays', 'FULL');

  const [year, setYear] = useState(new Date().getFullYear());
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

  const holidays = useQuery({ queryKey: ['holidays', year], queryFn: () => holidaysApi.list(year) });
  const list = useMemo(() => holidays.data?.holidays ?? [], [holidays.data]);

  const active: Selection | null = selection ?? (list[0] ? { type: 'holiday', id: list[0].id } : null);
  const isNew = active?.type === 'new';
  const record = active?.type === 'holiday' ? list.find((h) => h.id === active.id) : undefined;

  const initial = useMemo<HolidayInput | null>(() => {
    if (isNew) return { ...blank, date: `${year}-01-01` };
    return record ? { date: record.date, nature: record.nature, isFullDay: record.isFullDay, periods: record.periods } : null;
  }, [isNew, record, year]);
  const initialKey = isNew ? `new:${year}` : record ? `${record.id}:${record.date}:${record.nature}:${record.isFullDay}:${record.periods.join(',')}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<HolidayInput>(blank);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey: ['holidays'] });
    setSelection(id === null ? null : { type: 'holiday', id });
    setErrors([]);
    setFieldErrors({});
  };
  const save = useMutation({
    mutationFn: () => (isNew ? holidaysApi.create(form) : holidaysApi.update((record as HolidayRecord).id, form)),
    onSuccess: (result) => {
      // The saved date may belong to another year: follow it.
      const savedYear = Number(result.date.slice(0, 4));
      if (savedYear !== year) setYear(savedYear);
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => holidaysApi.remove((record as HolidayRecord).id),
    onSuccess: () => afterChange(null),
    onError: showError,
  });
  const sundays = useMutation({
    mutationFn: () => holidaysApi.addSundays(year),
    onSuccess: () => afterChange(null),
    onError: showError,
  });
  const busy = save.isPending || remove.isPending || sundays.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const reset = (next: Selection | null) => {
    setSelection(next);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const change = (next: Partial<HolidayInput>) => {
    setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => !(k in next) && !(k === 'periods' && 'isFullDay' in next))));
    setForm({ ...form, ...next });
    setSaved(false);
  };
  const togglePeriod = (p: number) =>
    change({ periods: form.periods.includes(p) ? form.periods.filter((x) => x !== p) : [...form.periods, p].sort((a, b) => a - b) });

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
  const years = Array.from({ length: 7 }, (_, i) => new Date().getFullYear() - 2 + i);

  const iconProps = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
  const menuActions: RailAction[] = [
    {
      key: 'print',
      label: 'Print list',
      disabled: list.length === 0,
      onClick: () => printHolidays(year, list),
      icon: (
        <svg {...iconProps}>
          <path d="M6 9V3h12v6" />
          <rect x="4" y="9" width="16" height="8" rx="2" />
          <path d="M7 14h10v7H7z" />
        </svg>
      ),
    },
    ...(canEdit
      ? [
          {
            key: 'sundays',
            label: 'Add all Sundays',
            disabled: busy,
            onClick: () => void askConfirm(`Add every Sunday of ${year} as a full-day holiday? Dates that already have a holiday are left alone.`).then((ok) => ok && sundays.mutate()),
            icon: (
              <svg {...iconProps}>
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4M12 14v4M10 16h4" />
              </svg>
            ),
          },
        ]
      : []),
  ];

  let emptyText = 'Choose a holiday on the left.';
  if (holidays.isError) emptyText = 'Could not load this screen.';
  else if (holidays.isLoading) emptyText = 'Loading…';
  else if (list.length === 0) emptyText = canEdit ? `No holidays in ${year} yet. Use "New holiday", or "Add Sundays" to add every Sunday.` : `No holidays in ${year} yet.`;

  return (
    <MasterDetail
      storageKey="holidays"
      listTitle="List of holidays"
      listCount={list.length}
      listActions={
        <>
          {canEdit && (
            <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
              New holiday
            </button>
          )}
          <ActionMenu actions={menuActions} />
        </>
      }
      list={
        <>
          <div className="border-b border-line p-2">
            <label htmlFor="h-year" className="mb-0.5 block text-xs text-muted">Year</label>
            <select id="h-year" className="w-full rounded border border-line bg-surface px-2 py-1.5" value={year} onChange={(e) => {
                const next = Number(e.target.value);
                void confirmDiscard().then((ok) => ok && (setYear(next), reset(null)));
              }}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
                <tr>
                  <th className="px-2 py-1.5 font-bold">S.No</th>
                  <th className="px-2 py-1.5 font-bold">Date</th>
                  <th className="px-2 py-1.5 font-bold">Day</th>
                  <th className="px-2 py-1.5 font-bold">Nature</th>
                  <th className="px-2 py-1.5 font-bold">Hours</th>
                </tr>
              </thead>
              <tbody>
                {list.map((h, i) => (
                  <tr
                    key={h.id}
                    aria-current={record?.id === h.id}
                    onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'holiday', id: h.id }))}
                    className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                  >
                    <td className="px-2 py-1.5">{i + 1}</td>
                    <td className="whitespace-nowrap px-2 py-1.5">
                      <button type="button" className="text-left">{displayDate(h.date)}</button>
                    </td>
                    <td className="px-2 py-1.5">{h.day}</td>
                    <td className="px-2 py-1.5">{h.nature}</td>
                    <td className="px-2 py-1.5">{hoursLabel(h)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 && <p className="p-3 text-muted">{holidays.isLoading ? 'Loading…' : `No holidays in ${year}.`}</p>}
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
              <button type="button" disabled={busy} onClick={() => void askConfirm(`Delete the holiday on ${displayDate(record?.date ?? '')}? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())} className={`${btn} border-line bg-surface text-bad`}>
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
          <SectionBar>Holiday</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <div>
              <label htmlFor="hd-date" className="mb-0.5 block text-xs text-muted">Date</label>
              <input id="hd-date" type="date" className={inputCls} value={form.date} aria-invalid={fieldErrors.date ? true : undefined} onChange={(e) => change({ date: e.target.value })} />
              <FieldError message={fieldErrors.date} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="hd-nature" className="mb-0.5 block text-xs text-muted">Nature</label>
              <input id="hd-nature" className={inputCls} maxLength={120} value={form.nature} aria-invalid={fieldErrors.nature ? true : undefined} onChange={(e) => change({ nature: e.target.value })} />
              <FieldError message={fieldErrors.nature} />
            </div>
            <fieldset className="col-span-full">
              <legend className="mb-0.5 text-xs text-muted">Applies to</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-1 py-1.5">
                <label className="inline-flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={form.isFullDay} onChange={(e) => change({ isFullDay: e.target.checked, periods: e.target.checked ? [] : form.periods })} />
                  Full
                </label>
                {PERIODS.map((p) => (
                  <label key={p} className={`inline-flex items-center gap-2 ${form.isFullDay ? 'opacity-50' : ''}`}>
                    <input type="checkbox" disabled={form.isFullDay} checked={form.periods.includes(p)} onChange={() => togglePeriod(p)} />
                    {PERIOD_LABEL[p]}
                  </label>
                ))}
              </div>
              <FieldError message={fieldErrors.periods} />
            </fieldset>
          </div>
        </fieldset>
      )}
    </MasterDetail>
  );
}
