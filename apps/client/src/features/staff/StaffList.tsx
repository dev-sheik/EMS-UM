import { useMemo, useState } from 'react';
import { STAFF_CATEGORIES, type LookupOption, type StaffCategory, type StaffNode } from '@ems/shared';

interface Props {
  staff: StaffNode[];
  departments: LookupOption[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';

/** Filters by category and department, a name search, then the staff as a table. */
export function StaffList({ staff, departments, selectedId, onSelect }: Props) {
  const [category, setCategory] = useState<StaffCategory | ''>('');
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [search, setSearch] = useState('');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    // External staff belong to a board rather than a department, and the list's "Department / board" column shows
    // whichever applies. The filter matches that column, so choosing ECE finds both ECE staff and ECE-board staff.
    const wanted = departmentId === '' ? '' : (departments.find((d) => d.id === departmentId)?.name ?? '').trim().toLowerCase();
    return staff.filter(
      (s) =>
        (category === '' || s.category === category) &&
        (departmentId === '' || s.departmentId === departmentId || (wanted !== '' && s.departmentOrBoard.trim().toLowerCase() === wanted)) &&
        (q === '' || `${s.name} ${s.code}`.toLowerCase().includes(q)),
    );
  }, [staff, departments, category, departmentId, search]);

  return (
    <>
      <div className="grid grid-cols-2 gap-2 border-b border-line p-2">
        <div>
          <label htmlFor="f-category" className="mb-0.5 block text-xs text-muted">Staffs of</label>
          <select id="f-category" className={selectCls} value={category} onChange={(e) => setCategory(e.target.value as StaffCategory | '')}>
            <option value="">All</option>
            {STAFF_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-department" className="mb-0.5 block text-xs text-muted">Department</label>
          <select id="f-department" className={selectCls} value={departmentId} onChange={(e) => setDepartmentId(e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">All</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <input
          type="search"
          aria-label="Search staff by name or code"
          placeholder="Search by name or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="col-span-2 rounded border border-line bg-surface-2 px-2.5 py-1.5"
        />
      </div>
      <div className="">
        <table className="w-full border-collapse text-[13px]">
          <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
            <tr>
              <th className="px-2 py-1.5 font-bold">S.No</th>
              <th className="px-2 py-1.5 font-bold">Staff name</th>
              <th className="px-2 py-1.5 font-bold">Department / board</th>
              <th className="px-2 py-1.5 font-bold">College</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s, i) => (
              <tr
                key={s.id}
                aria-current={s.id === selectedId}
                onClick={() => onSelect(s.id)}
                className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
              >
                <td className="px-2 py-1.5">{i + 1}</td>
                <td className="px-2 py-1.5">
                  <button type="button" onClick={() => onSelect(s.id)} className="text-left">{s.name}</button>
                  {s.status !== 'ACTIVE' && <span className="ml-1.5 text-[11px] text-muted">({s.status.toLowerCase()})</span>}
                </td>
                <td className="px-2 py-1.5">{s.departmentOrBoard}</td>
                <td className="px-2 py-1.5">{s.institution}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="p-3 text-muted">{staff.length === 0 ? 'No staff yet. Use "New staff" to add the first one.' : 'Nobody matches these filters.'}</p>
        )}
      </div>
    </>
  );
}
