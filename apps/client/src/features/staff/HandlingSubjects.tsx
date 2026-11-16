import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SECTIONS, type BranchOption, type HandledSubject } from '@ems/shared';
import { staffApi } from './api';

interface Props {
  rows: HandledSubject[];
  onChange: (rows: HandledSubject[]) => void;
  /** Years that have subjects, newest first. */
  years: number[];
  branches: BranchOption[];
}

const selectCls = 'rounded border border-line bg-surface px-2 py-1';
const smallBtn = 'rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-50';

/**
 * "Subjects handling": the subjects this person handles, one row per subject and section. Pick a year and course, tick the
 * subjects, choose the section and add them. Saved together with the staff record by the Save button.
 */
export function HandlingSubjects({ rows, onChange, years, branches }: Readonly<Props>) {
  const [year, setYear] = useState<number | ''>(years[0] ?? '');
  const [branchId, setBranchId] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [section, setSection] = useState('');

  const options = useQuery({
    queryKey: ['staff', 'subject-options', year, branchId],
    queryFn: () => staffApi.subjectOptions(year as number, branchId as number),
    enabled: year !== '' && branchId !== '',
    staleTime: 30_000,
  });
  const branchName = branches.find((b) => b.id === branchId)?.name ?? '';

  const assignedIds = useMemo(() => new Set(rows.map((r) => r.subjectId)), [rows]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (options.data ?? []).filter((o) => q === '' || `${o.code} ${o.name}`.toLowerCase().includes(q));
  }, [options.data, search]);
  const pickable = shown.filter((o) => !assignedIds.has(o.id));

  const toggle = (id: number) =>
    setTicked((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const add = () => {
    const chosen = (options.data ?? []).filter((o) => ticked.has(o.id) && !assignedIds.has(o.id));
    if (chosen.length === 0 || year === '') return;
    onChange([
      ...rows,
      ...chosen.map((o) => ({ subjectId: o.id, academicYear: year, branch: branchName, code: o.code, name: o.name, section })),
    ]);
    setTicked(new Set());
  };

  const update = (index: number, change: Partial<HandledSubject>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...change } : r)));
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index));
  const duplicate = (r: HandledSubject, index: number) => rows.some((o, i) => i !== index && o.subjectId === r.subjectId && o.section === r.section);

  return (
    <div className="px-3.5 py-3">
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">No subjects assigned yet. Add some below, then Save.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-fg">
                <th className="px-2 py-1 font-bold">Year</th>
                <th className="px-2 py-1 font-bold">Course</th>
                <th className="px-2 py-1 font-bold">Code</th>
                <th className="px-2 py-1 font-bold">Subject</th>
                <th className="px-2 py-1 font-bold">Sec.</th>
                <th className="px-2 py-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s, i) => (
                <tr key={`${s.subjectId}:${i}`} className="border-t border-line">
                  <td className="px-2 py-1">{s.academicYear}</td>
                  <td className="px-2 py-1">{s.branch}</td>
                  <td className="px-2 py-1 font-mono text-xs">{s.code}</td>
                  <td className="px-2 py-1">{s.name}</td>
                  <td className="px-2 py-1">
                    <select aria-label={`Section for ${s.code}`} className={`${selectCls} w-20 ${duplicate(s, i) ? 'border-bad' : ''}`} value={s.section} onChange={(e) => update(i, { section: e.target.value })}>
                      <option value="">All</option>
                      {SECTIONS.map((x) => (
                        <option key={x} value={x}>{x}</option>
                      ))}
                    </select>
                    {duplicate(s, i) && <div className="text-[11px] text-bad">Listed twice</div>}
                  </td>
                  <td className="px-2 py-1 text-right">
                    <button type="button" aria-label={`Remove ${s.code}`} title="Remove" onClick={() => remove(i)} className="inline-flex size-7 items-center justify-center rounded border border-line bg-surface text-bad">
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 rounded border border-line p-2.5">
        <div className="mb-2 text-xs font-semibold text-tint-fg">Add subjects</div>
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2 text-[13px]">
          <label className="block">
            <span className="mb-0.5 block text-xs text-muted">Year</span>
            <select aria-label="Year" className={selectCls} value={year} onChange={(e) => { setYear(e.target.value === '' ? '' : Number(e.target.value)); setTicked(new Set()); }}>
              <option value="">Choose…</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="block min-w-[240px] flex-1">
            <span className="mb-0.5 block text-xs text-muted">Course</span>
            <select aria-label="Course" className={`${selectCls} w-full`} value={branchId} onChange={(e) => { setBranchId(e.target.value === '' ? '' : Number(e.target.value)); setTicked(new Set()); }}>
              <option value="">Choose the course…</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.path})</option>
              ))}
            </select>
          </label>
          <label className="block min-w-[180px] flex-1">
            <span className="mb-0.5 block text-xs text-muted">Search</span>
            <input type="search" aria-label="Search subjects" placeholder="Code or name" value={search} onChange={(e) => setSearch(e.target.value)} className={`${selectCls} w-full bg-surface-2`} />
          </label>
        </div>

        <div className="mt-2 max-h-52 overflow-auto rounded border border-line" role="group" aria-label="Subjects to add">
          {year === '' || branchId === '' ? (
            <p className="p-3 text-[13px] text-muted">Choose a year and a course to see its subjects.</p>
          ) : options.isLoading ? (
            <p className="p-3 text-[13px] text-muted">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="p-3 text-[13px] text-muted">No subjects found.</p>
          ) : (
            <ul>
              {shown.map((o) => {
                const taken = assignedIds.has(o.id);
                return (
                  <li key={o.id} className="border-b border-line last:border-b-0">
                    <label className={`flex cursor-pointer items-start gap-2 px-2.5 py-1.5 text-[13px] ${taken ? 'text-muted' : 'hover:bg-surface-2'}`}>
                      <input type="checkbox" className="mt-0.5" disabled={taken} checked={taken || ticked.has(o.id)} onChange={() => toggle(o.id)} />
                      <span className="w-24 shrink-0 font-mono text-xs">{o.code}</span>
                      <span className="flex-1">{o.name}</span>
                      <span className="shrink-0 text-xs text-muted">{taken ? 'assigned' : o.semesterNo === null ? '' : `Sem ${o.semesterNo}`}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px]">
          <label className="inline-flex items-center gap-2">
            <span className="text-xs text-muted">Section</span>
            <select aria-label="Section for the subjects being added" className={`${selectCls} w-20`} value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">All</option>
              {SECTIONS.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          </label>
          <span className="flex-1" />
          <button type="button" className={`${smallBtn} border-line bg-surface text-fg`} disabled={pickable.length === 0} onClick={() => setTicked(new Set(pickable.map((o) => o.id)))}>
            Tick all shown
          </button>
          <button type="button" className={`${smallBtn} border-line bg-surface text-fg`} disabled={ticked.size === 0} onClick={() => setTicked(new Set())}>
            Clear
          </button>
          <button
            type="button"
            className={`${smallBtn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100!`}
            disabled={ticked.size === 0}
            onClick={add}
          >
            Add {ticked.size > 0 ? `${ticked.size} selected` : 'selected'}
          </button>
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted">Added subjects are saved with the Save button. Section "All" means every section.</p>
      </div>
    </div>
  );
}
