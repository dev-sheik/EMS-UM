import { useState } from 'react';
import { BT_LEVELS, type OutcomeRow } from '@ems/shared';

interface Props {
  rows: OutcomeRow[];
  onChange: (rows: OutcomeRow[]) => void;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1';
const iconBtn = 'inline-flex size-7 items-center justify-center rounded border text-sm font-semibold disabled:opacity-40';

/**
 * "Course outcome and programme outcome mapping": one row per course outcome (CO1, CO2, ...),
 * numbered by order. "+" adds the next outcome; the radio picks a row and "×" removes it.
 */
export function Outcomes({ rows, onChange }: Props) {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);

  const update = (index: number, change: Partial<OutcomeRow>) =>
    onChange(rows.map((r, i) => (i === index ? { ...r, ...change } : r)));
  const remove = () => {
    if (picked === null) return;
    onChange(rows.filter((_, i) => i !== picked));
    setPicked(null);
  };

  return (
    <>
      <div className="mt-3.5 flex items-center gap-2 border-y border-line bg-tint px-3.5 py-1.5 text-[12.5px] font-semibold tracking-wide text-tint-fg">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-2 text-left font-semibold">
          <span aria-hidden>{open ? '▾' : '▸'}</span>
          Course outcome and programme outcome mapping
        </button>
        <span className="font-normal opacity-85">{rows.length} outcomes</span>
      </div>
      {open && (
        <div className="px-3.5 py-3">
          <table className="w-full min-w-[480px] border-collapse">
            <thead>
              <tr className="text-left text-xs text-fg">
                <th className="w-8 px-2 py-1" />
                <th className="w-20 px-2 py-1 font-bold">CO</th>
                <th className="px-2 py-1 font-bold">PO mapping</th>
                <th className="w-32 px-2 py-1 font-bold">BT level</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td className="px-2 py-1">
                    <input type="radio" name="outcome-row" aria-label={`Select CO${i + 1}`} checked={picked === i} onChange={() => setPicked(i)} />
                  </td>
                  <td className="px-2 py-1 text-[13px] font-medium">CO{i + 1}</td>
                  <td className="px-2 py-1">
                    <input aria-label={`PO mapping of CO${i + 1}`} className={inputCls} maxLength={100} placeholder="For example PO1, PO2, PO5" value={row.poMapping} onChange={(e) => update(i, { poMapping: e.target.value })} />
                  </td>
                  <td className="px-2 py-1">
                    <select aria-label={`BT level of CO${i + 1}`} className={inputCls} value={row.btLevel} onChange={(e) => update(i, { btLevel: e.target.value })}>
                      <option value="">—</option>
                      {BT_LEVELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-1 text-[13px] text-muted">No course outcomes yet. Use + to add CO1.</p>}
          <div className="mt-2 flex gap-1.5">
            <button type="button" aria-label="Add the next course outcome" title="Add the next course outcome" disabled={rows.length >= 20} onClick={() => onChange([...rows, { poMapping: '', btLevel: '' }])} className={`${iconBtn} border-brand bg-brand text-brand-fg`}>
              +
            </button>
            <button type="button" aria-label="Remove the selected outcome" title="Remove the selected outcome" disabled={picked === null} onClick={remove} className={`${iconBtn} border-line bg-surface text-bad`}>
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
