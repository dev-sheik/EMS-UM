import { useState } from 'react';
import { SECTIONS, type HandlingStaffRow, type StaffOption } from '@ems/shared';

interface Props {
  rows: HandlingStaffRow[];
  staff: StaffOption[];
  onChange: (rows: HandlingStaffRow[]) => void;
}

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1';
const iconBtn = 'inline-flex size-7 items-center justify-center rounded border text-sm font-semibold disabled:opacity-40';

/**
 * "Handling staff details": one row per staff member and section. The radio picks a row,
 * "+" adds a row and "×" removes the picked row. Saved together with the subject.
 */
export function HandlingStaff({ rows, staff, onChange }: Props) {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);

  const update = (index: number, change: Partial<HandlingStaffRow>) =>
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
          Handling staff details
        </button>
        <span className="font-normal opacity-85">{rows.length} assigned</span>
      </div>
      {open && (
        <div className="px-3.5 py-3">
          <table className="w-full min-w-[520px] border-collapse">
            <thead>
              <tr className="text-left text-xs text-fg">
                <th className="w-8 px-2 py-1" />
                <th className="w-24 px-2 py-1 font-bold">Sec.</th>
                <th className="px-2 py-1 font-bold">Staff name</th>
                <th className="w-40 px-2 py-1 font-bold">Login</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const member = staff.find((s) => s.id === row.staffId);
                return (
                  <tr key={i}>
                    <td className="px-2 py-1">
                      <input type="radio" name="handling-row" aria-label={`Select row ${i + 1}`} checked={picked === i} onChange={() => setPicked(i)} />
                    </td>
                    <td className="px-2 py-1">
                      <select aria-label={`Section, row ${i + 1}`} className={selectCls} value={row.section} onChange={(e) => update(i, { section: e.target.value })}>
                        <option value="">—</option>
                        {SECTIONS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1">
                      <select aria-label={`Staff name, row ${i + 1}`} className={selectCls} value={row.staffId ?? ''} onChange={(e) => update(i, { staffId: e.target.value === '' ? null : Number(e.target.value) })}>
                        <option value="">Select…</option>
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1 text-[13px]">{member?.loginId ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="py-1 text-[13px] text-muted">
              {staff.length === 0 ? 'No staff have been added yet. They are added in the Staff module.' : 'No staff assigned yet.'}
            </p>
          )}
          <div className="mt-2 flex gap-1.5">
            <button type="button" aria-label="Add a row" title="Add a row" onClick={() => onChange([...rows, { staffId: null, section: '' }])} className={`${iconBtn} border-brand bg-brand text-brand-fg`}>
              +
            </button>
            <button type="button" aria-label="Remove the selected row" title="Remove the selected row" disabled={picked === null} onClick={remove} className={`${iconBtn} border-line bg-surface text-bad`}>
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
