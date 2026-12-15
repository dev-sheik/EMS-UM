import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NUMBERING_ORDERS, SEAT_DIRECTIONS, availableSeatCount, damagedSeatNumbers, isSeatDamaged, seatGrid, type ExamHallInput, type ExamHallRecord } from '@ems/shared';
import { ChoiceBoxes } from '../../components/ChoiceBoxes';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { FieldError } from '../../components/FieldError';
import { splitErrors } from '../../lib/errors';

type Selection = { type: 'hall'; id: number } | { type: 'new' };

const blank: ExamHallInput = { name: '', rowCount: 5, columnCount: 6, numberingOrder: 'VERTICAL', direction: 'STRAIGHT', occupants: 30, damagedSeats: [] };
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const queryKey = ['exam-halls'];
/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['name', 'rowCount', 'columnCount', 'occupants']);

const hallsApi = {
  list: async () => (await api.get<ExamHallRecord[]>('/exam-halls')).data,
  create: async (body: ExamHallInput) => (await api.post<ExamHallRecord>('/exam-halls', body)).data,
  update: async (id: number, body: ExamHallInput) => (await api.put<ExamHallRecord>(`/exam-halls/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/exam-halls/${id}`);
  },
};

const toNumber = (v: string): number => (v === '' ? 0 : Number(v));

type Dimension = 'rows' | 'columns';

/**
 * Checks what was typed into Rows or Columns. Only a whole number from 1 to 50 is a usable size, so
 * only such a value may reach the seating preview and the server; anything else gets a message
 * next to the field (the wording matches the server's own rules).
 */
export function dimensionProblem(text: string, label: Dimension): string | null {
  const singular = label === 'rows' ? 'row' : 'column';
  if (text.trim() === '') return `Enter the number of ${label}`;
  const n = Number(text);
  if (!Number.isFinite(n)) return `Enter the number of ${label}`;
  if (!Number.isInteger(n)) return `The number of ${label} must be a whole number`;
  if (n < 1) return `There must be at least 1 ${singular}`;
  if (n > 50) return `There cannot be more than 50 ${label}`;
  return null;
}

/** Visual preview of the seat numbering for the hall as currently configured. */
function SeatPreview({ hall, canMark, onToggle }: Readonly<{ hall: ExamHallInput; canMark: boolean; onToggle: (row: number, column: number) => void }>) {
  const valid = hall.rowCount >= 1 && hall.columnCount >= 1 && hall.rowCount <= 50 && hall.columnCount <= 50;
  const grid = useMemo(() => (valid ? seatGrid(hall) : []), [valid, hall]);
  const damagedCount = valid ? damagedSeatNumbers(hall).length : 0;
  if (!valid) return <p className="px-3.5 py-3 text-[13px] text-muted">Enter the rows and columns to see the seating.</p>;
  return (
    <div className="overflow-x-auto px-3.5 py-3">
      <p className="mb-2 text-[12.5px] text-muted">
        {hall.name || 'Hall'}: {hall.rowCount} × {hall.columnCount}, {hall.numberingOrder.toLowerCase()} numbering, {hall.direction.toLowerCase()}, {hall.occupants} occupants. Front of the hall is at the top.
      </p>
      <p className="mb-2 text-[12.5px]" aria-live="polite" data-testid="seat-capacity">
        <span>Total seats: <b>{hall.occupants}</b></span>
        <span className="ml-4 text-bad">Damaged: <b>{damagedCount}</b></span>
        <span className="ml-4">Available capacity: <b>{availableSeatCount(hall)}</b></span>
        {canMark && <span className="ml-4 text-muted">Click a seat to mark it damaged; click it again to restore it.</span>}
      </p>
      <table className="border-separate border-spacing-2" aria-label="Seating arrangement preview">
        <tbody>
          {grid.map((row, r) => (
            <tr key={r}>
              {row.map((seat, c) => {
                if (seat === null) return <td key={c} className="h-14 min-w-14 rounded-md border border-dashed border-line text-center text-base text-transparent">·</td>;
                const broken = isSeatDamaged(hall.damagedSeats, r + 1, c + 1);
                return (
                  <td key={c} className="p-0">
                    <button
                      type="button"
                      disabled={!canMark}
                      aria-pressed={broken}
                      aria-label={`Seat ${seat}${broken ? ', damaged' : ''}`}
                      title={broken ? `Seat ${seat} is damaged` : `Seat ${seat}`}
                      data-damaged={broken}
                      data-row={r + 1}
                      data-column={c + 1}
                      onClick={() => onToggle(r + 1, c + 1)}
                      className={`h-14 min-w-14 w-full rounded-md border-2 text-center text-base font-semibold disabled:cursor-default ${broken ? 'border-bad bg-bad-bg text-bad line-through' : 'border-brand bg-tint text-tint-fg'} ${canMark ? 'cursor-pointer hover:border-brand-2' : ''}`}
                    >
                      {seat}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Examination halls and their seating layout. The whole list arrives in one call. */
export default function ExamHallsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('exam-halls', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const showError = (error: unknown) => {
    const { fields, general } = splitErrors(error, FIELD_KEYS);
    setFieldErrors(fields);
    setErrors(general);
  };
  const clearField = (...keys: string[]) => setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => !keys.includes(k))));
  const [saved, setSaved] = useState(false);

  const halls = useQuery({ queryKey, queryFn: hallsApi.list });
  const list = useMemo(() => halls.data ?? [], [halls.data]);

  const active: Selection | null = selection ?? (list[0] ? { type: 'hall', id: list[0].id } : null);
  const isNew = active?.type === 'new';
  const record = active?.type === 'hall' ? list.find((h) => h.id === active.id) : undefined;

  const initial = useMemo<ExamHallInput | null>(() => {
    if (isNew) return blank;
    if (!record) return null;
    return { name: record.name, rowCount: record.rowCount, columnCount: record.columnCount, numberingOrder: record.numberingOrder, direction: record.direction, occupants: record.occupants, damagedSeats: record.damagedSeats };
  }, [isNew, record]);
  const initialKey = isNew ? 'new' : record ? `${record.id}:${JSON.stringify(record)}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<ExamHallInput>(blank);
  // What is typed in Rows / Columns, kept apart from the hall itself: the hall (and so the preview and the
  // saved data) only ever receives a valid size, while an invalid entry stays visible with its message.
  const [typed, setTyped] = useState<Partial<Record<Dimension, string>>>({});
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    setTyped({});
    if (initial) setForm(initial);
  }
  const rowsText = typed.rows ?? String(form.rowCount);
  const columnsText = typed.columns ?? String(form.columnCount);
  const rowsProblem = dimensionProblem(rowsText, 'rows');
  const columnsProblem = dimensionProblem(columnsText, 'columns');
  const sizeInvalid = rowsProblem !== null || columnsProblem !== null;
  const dirty = initial !== null && (JSON.stringify(form) !== JSON.stringify(initial) || sizeInvalid);

  const afterChange = (id: number | null) => {
    void queryClient.invalidateQueries({ queryKey });
    setSelection(id === null ? null : { type: 'hall', id });
    setErrors([]);
    setFieldErrors({});
  };
  const save = useMutation({
    mutationFn: () => (isNew ? hallsApi.create(form) : hallsApi.update((record as ExamHallRecord).id, form)),
    onSuccess: (result) => {
      setTyped({});
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => hallsApi.remove((record as ExamHallRecord).id),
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
  const change = (next: Partial<ExamHallInput>) => {
    clearField(...Object.keys(next), ...(next.rowCount !== undefined || next.columnCount !== undefined ? ['occupants'] : []));
    setForm({ ...form, ...next });
    setSaved(false);
  };
  const changeSize = (dimension: Dimension, text: string) => {
    setTyped({ ...typed, [dimension]: text });
    setSaved(false);
    // A valid size takes effect at once; an invalid one leaves the previous valid size in place.
    if (dimensionProblem(text, dimension) === null) change(dimension === 'rows' ? { rowCount: Number(text) } : { columnCount: Number(text) });
  };

  /** A seat is identified by its row and column, so its damaged mark follows the physical seat whatever its number. */
  const toggleSeat = (row: number, column: number) =>
    change({
      damagedSeats: isSeatDamaged(form.damagedSeats, row, column)
        ? form.damagedSeats.filter((d) => d.row !== row || d.column !== column)
        : [...form.damagedSeats, { row, column }].sort((a, b) => a.row - b.row || a.column - b.column),
    });

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  let emptyText = 'Choose a hall on the left.';
  if (halls.isError) emptyText = 'Could not load this screen.';
  else if (halls.isLoading) emptyText = 'Loading…';
  else if (list.length === 0) emptyText = canEdit ? 'No halls yet. Use "New hall" to add the first one.' : 'No halls yet.';

  return (
    <MasterDetail
      storageKey="exam-halls"
      listTitle="Examination halls"
      listCount={list.length}
      listActions={
        canEdit && (
          <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
            New hall
          </button>
        )
      }
      list={
        <div className="">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-3 py-1.5 font-bold">Hall name</th>
                <th className="px-3 py-1.5 text-right font-bold">Seats</th>
                <th className="px-3 py-1.5 text-right font-bold">Available</th>
              </tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr
                  key={h.id}
                  aria-current={record?.id === h.id}
                  onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'hall', id: h.id }))}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-3 py-1.5">
                    <button type="button" className="text-left">{h.name}</button>
                  </td>
                  <td className="px-3 py-1.5 text-right">{h.occupants}</td>
                  <td className="px-3 py-1.5 text-right">{availableSeatCount(h)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="p-3 text-muted">{halls.isLoading ? 'Loading…' : 'No halls yet.'}</p>}
        </div>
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
            <button type="button" disabled={!dirty || busy} onClick={() => { setForm(initial); setTyped({}); setFieldErrors({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || busy || sizeInvalid} onClick={() => save.mutate()} className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface`}>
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
        <>
          <fieldset disabled={!canEdit} className="contents">
            <SectionBar>Hall configuration</SectionBar>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
              <div>
                <label htmlFor="h-name" className="mb-0.5 block text-xs text-muted">Hall name</label>
                <input id="h-name" className={inputCls} maxLength={60} value={form.name} aria-invalid={fieldErrors.name ? true : undefined} onChange={(e) => change({ name: e.target.value })} />
                <FieldError message={fieldErrors.name} />
              </div>
              <div>
                <span className="mb-0.5 block text-xs text-muted">Dimension (rows × columns)</span>
                <div className="flex items-center gap-2">
                  <input aria-label="Rows" type="number" min={1} max={50} step={1} className={inputCls} value={rowsText} aria-invalid={rowsProblem !== null} aria-describedby={rowsProblem ? 'h-rows-problem' : undefined} onChange={(e) => changeSize('rows', e.target.value)} />
                  <span aria-hidden>×</span>
                  <input aria-label="Columns" type="number" min={1} max={50} step={1} className={inputCls} value={columnsText} aria-invalid={columnsProblem !== null} aria-describedby={columnsProblem ? 'h-columns-problem' : undefined} onChange={(e) => changeSize('columns', e.target.value)} />
                </div>
                {rowsProblem && <p id="h-rows-problem" data-testid="rows-problem" className="mt-1 text-xs text-bad">Rows: {rowsProblem}. The seating below still shows the last valid size.</p>}
                {columnsProblem && <p id="h-columns-problem" data-testid="columns-problem" className="mt-1 text-xs text-bad">Columns: {columnsProblem}. The seating below still shows the last valid size.</p>}
                <FieldError message={fieldErrors.rowCount} />
                <FieldError message={fieldErrors.columnCount} />
              </div>
              <div>
                <label htmlFor="h-occupants" className="mb-0.5 block text-xs text-muted">No. of occupants</label>
                <input id="h-occupants" type="number" min={1} className={inputCls} value={form.occupants || ''} aria-invalid={fieldErrors.occupants ? true : undefined} onChange={(e) => change({ occupants: toNumber(e.target.value) })} />
                <FieldError message={fieldErrors.occupants} />
              </div>
              <ChoiceBoxes legend="Numbering order" options={NUMBERING_ORDERS} value={form.numberingOrder} onChange={(numberingOrder) => change({ numberingOrder })} />
              <ChoiceBoxes legend="Direction" options={SEAT_DIRECTIONS} value={form.direction} onChange={(direction) => change({ direction })} />
            </div>
          </fieldset>
          <SectionBar aside={canEdit ? "Updates as you type. Click seats to mark them damaged" : "Updates as you type"}>Seating arrangement preview</SectionBar>
          <SeatPreview hall={form} canMark={canEdit} onToggle={toggleSeat} />
        </>
      )}
    </MasterDetail>
  );
}
