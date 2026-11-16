import { useState } from 'react';
import { availableSeatCount, type SeatHall } from '@ems/shared';

interface Props {
  halls: SeatHall[];
  selected: number[];
  /** Seats the students need. */
  required: number;
  onSave: (hallIds: number[]) => void;
  onClose: () => void;
}

const btn = 'rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg disabled:opacity-50';

/** The Select Halls dialog: available halls on the left, the halls of the plan (in fill order) on the right. */
export function HallPicker({ halls, selected, required, onSave, onClose }: Readonly<Props>) {
  const [chosen, setChosen] = useState<number[]>(selected);
  const [pickLeft, setPickLeft] = useState<number[]>([]);
  const [pickRight, setPickRight] = useState<number[]>([]);

  const byId = new Map(halls.map((h) => [h.id, h]));
  const available = halls.filter((h) => !chosen.includes(h.id));
  const seats = (h: SeatHall) => availableSeatCount(h);
  const allotted = chosen.reduce((n, id) => n + seats(byId.get(id) as SeatHall), 0);

  const toggle = (list: number[], set: (v: number[]) => void, id: number) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const move = (id: number, by: number) =>
    setChosen((c) => {
      const i = c.indexOf(id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= c.length) return c;
      const next = [...c];
      [next[i], next[j]] = [next[j] as number, next[i] as number];
      return next;
    });

  const list = (title: string, ids: number[], picked: number[], set: (v: number[]) => void, ordered: boolean) => (
    <div className="min-w-0 flex-1">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      <ul className="h-64 overflow-y-auto rounded border border-line">
        {ids.length === 0 && <li className="p-3 text-[13px] text-muted">None</li>}
        {ids.map((id) => {
          const h = byId.get(id) as SeatHall;
          return (
            <li key={id} className="flex items-center gap-2 border-b border-line px-2 py-1 text-[13px] last:border-b-0">
              <input type="checkbox" aria-label={`Select ${h.name}`} checked={picked.includes(id)} onChange={() => toggle(picked, set, id)} />
              <span className="flex-1">{h.name}</span>
              <span className="text-muted">{seats(h)}</span>
              {ordered && (
                <span className="flex gap-1">
                  <button type="button" aria-label={`Move ${h.name} up`} className="rounded border border-line px-1.5 text-xs" onClick={() => move(id, -1)}>↑</button>
                  <button type="button" aria-label={`Move ${h.name} down`} className="rounded border border-line px-1.5 text-xs" onClick={() => move(id, 1)}>↓</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Select halls" className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 print:hidden">
      <div className="w-full max-w-2xl rounded border border-line bg-surface p-4 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold">Select halls</h2>
        <div className="flex gap-3">
          {list('Available halls (seats)', available.map((h) => h.id), pickLeft, setPickLeft, false)}
          <div className="flex flex-col justify-center gap-2">
            <button type="button" className={btn} disabled={pickLeft.length === 0} onClick={() => (setChosen([...chosen, ...pickLeft]), setPickLeft([]))} aria-label="Move selected halls into the plan">&gt;&gt;&gt;</button>
            <button type="button" className={btn} disabled={pickRight.length === 0} onClick={() => (setChosen(chosen.filter((id) => !pickRight.includes(id))), setPickRight([]))} aria-label="Remove selected halls from the plan">&lt;&lt;&lt;</button>
          </div>
          {list('Selected halls (fill order)', chosen, pickRight, setPickRight, true)}
        </div>
        <p className={`mt-3 text-[13px] ${allotted >= required ? '' : 'text-warn'}`} role="status">
          Required seats: <b>{required}</b> · Available seats: <b>{allotted}</b>
          {allotted < required ? ` · ${required - allotted} more needed` : ' · enough'}
        </p>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className={btn} onClick={onClose}>Close</button>
          <button type="button" className="rounded border border-brand bg-brand px-3 py-1 text-xs font-medium text-brand-fg" disabled={chosen.length === 0} onClick={() => onSave(chosen)}>Save</button>
        </div>
      </div>
    </div>
  );
}
