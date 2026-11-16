import { useState } from 'react';
import { type ProgrammeNode } from '@ems/shared';

interface Props {
  nodes: ProgrammeNode[];
  selectedId: number | null;
  canEdit: boolean;
  onSelect: (id: number) => void;
  /** Start a new node under this parent (null for a new top-level level). */
  onNew: (parentId: number) => void;
  /** Create under a node what sat under it in the nearest earlier academic year. */
  onCopyDown: (id: number) => void;
}

/** A square with a down arrow: bring down what sat under this record in the earlier academic year. */
function CopyDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2.5" />
      <path d="M8 4.5v5.5M5.5 8l2.5 2.5L10.5 8" />
    </svg>
  );
}

const matches = (n: ProgrammeNode, q: string) =>
  !q || `${n.name} ${n.code} ${n.shortName}`.toLowerCase().includes(q);

const addBtn =
  'rounded border border-line bg-surface px-1.5 py-px text-[11.5px] font-normal text-muted hover:border-brand-2 hover:text-fg';

/**
 * Grouped list: each level is a collapsible header, with its categories as sub-headings and
 * its branches as rows. The hierarchy is only three levels deep, so no tree widget is needed.
 */
export function ProgrammeList({ nodes, selectedId, canEdit, onSelect, onNew, onCopyDown }: Props) {
  const [search, setSearch] = useState('');
  // Opens on the newest academic year; "All academic years" is chosen on purpose (empty text).
  const [pickedYear, setYear] = useState<string | undefined>(undefined);
  const [closed, setClosed] = useState<Record<number, boolean>>({});
  const q = search.trim().toLowerCase();

  const years = [...new Set(nodes.map((n) => n.academicYear).filter((y) => y > 0))].sort((a, b) => b - a);
  const year = pickedYear ?? (years[0] ? String(years[0]) : '');
  /** Whether an earlier academic year of this record has something under it that could be copied down. */
  const hasEarlier = (n: ProgrammeNode) => {
    const parentCode = n.parentId === null ? null : (nodes.find((x) => x.id === n.parentId)?.code ?? null);
    return nodes.some(
      (o) =>
        o.id !== n.id && o.kind === n.kind && o.code === n.code && o.academicYear < n.academicYear && o.academicYear > 0 &&
        (n.parentId === null ? o.parentId === null : nodes.find((x) => x.id === o.parentId)?.code === parentCode) &&
        nodes.some((c) => c.parentId === o.id),
    );
  };
  const copyBtn = 'inline-flex items-center rounded border border-line bg-surface px-1.5 py-1 text-fg hover:border-brand-2';
  // A node passes the year filter on its own year; its ancestors stay visible so it keeps its place.
  const yearOk = (n: ProgrammeNode) => !year || String(n.academicYear) === year;
  const kids = (parentId: number | null) => nodes.filter((n) => n.parentId === parentId);
  const visible = (n: ProgrammeNode): boolean => (yearOk(n) && matches(n, q)) || kids(n.id).some(visible);
  const levels = kids(null).filter(visible);

  return (
    <>
      <select
        aria-label="Filter by academic year"
        value={year}
        onChange={(e) => setYear(e.target.value)}
        className="mx-2 mt-2 block w-[calc(100%-1rem)] rounded border border-line bg-surface-2 px-2.5 py-1.5"
      >
        <option value="">All academic years</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <input
        type="search"
        aria-label="Search programmes and branches"
        placeholder="Search programmes and branches"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="m-2 block w-[calc(100%-1rem)] rounded border border-line bg-surface-2 px-2.5 py-1.5"
      />
      <div className="pb-1.5">
        {nodes.length === 0 && (
          <p className="p-3 text-muted">No programmes yet. Use "New level" to add the first one, for example Under Graduate.</p>
        )}
        {nodes.length > 0 && levels.length === 0 && <p className="p-3 text-muted">Nothing matches.</p>}

        {levels.map((level) => {
          const open = q ? true : !closed[level.id];
          const categories = kids(level.id).filter(visible);
          const branchCount = kids(level.id).reduce((n, c) => n + kids(c.id).length, 0);
          return (
            <div key={level.id}>
              <div
                aria-current={level.id === selectedId}
                className="sticky top-0 z-[1] flex items-center gap-1 border-b border-l-[3px] border-b-line border-l-transparent bg-surface-2 pr-2 font-semibold aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={open ? `Collapse ${level.name}` : `Expand ${level.name}`}
                  onClick={() => setClosed({ ...closed, [level.id]: open })}
                  className="px-2.5 py-2 text-muted"
                >
                  {open ? '▾' : '▸'}
                </button>
                <button type="button" onClick={() => onSelect(level.id)} className="min-w-0 flex-1 truncate py-2 text-left">
                  {level.name}
                  {level.academicYear > 0 && <span className="ml-2 text-xs font-normal text-muted">{level.academicYear}</span>}
                </button>
                <span className="text-xs font-normal text-muted">{branchCount} branches</span>
                {canEdit && (
                  <button type="button" onClick={() => onNew(level.id)} className={addBtn} title="Add a category under this level">
                    + category
                  </button>
                )}
                {canEdit && hasEarlier(level) && (
                  <button type="button" onClick={() => window.confirm(`Create every category of the earlier academic year under "${level.name}" ${level.academicYear}, with this level's fees?`) && onCopyDown(level.id)} className={copyBtn} aria-label={`Copy all categories from the earlier academic year into ${level.name} ${level.academicYear}`} title="Create all categories from the earlier academic year, with this level's fees">
                    <CopyDownIcon />
                  </button>
                )}
              </div>

              {open &&
                categories.map((category) => {
                  const branches = kids(category.id).filter((b) => yearOk(b) && (matches(b, q) || matches(category, q) || matches(level, q)));
                  return (
                    <div key={category.id}>
                      <div
                        aria-current={category.id === selectedId}
                        className="flex items-center gap-2 border-b border-l-[3px] border-b-line border-l-transparent py-1.5 pl-7 pr-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(category.id)}
                          className="min-w-0 flex-1 truncate text-left text-[11.5px] font-semibold uppercase tracking-wider text-muted hover:text-fg"
                        >
                          {category.name}
                          {category.academicYear > 0 && <span className="ml-2 font-normal normal-case">{category.academicYear}</span>}
                        </button>
                        {canEdit && (
                          <button type="button" onClick={() => onNew(category.id)} className={addBtn} title="Add a branch under this category">
                            + branch
                          </button>
                        )}
                        {canEdit && hasEarlier(category) && (
                          <button type="button" onClick={() => window.confirm(`Create every branch of the earlier academic year under "${category.name}" ${category.academicYear}, with this category's fees?`) && onCopyDown(category.id)} className={copyBtn} aria-label={`Copy all branches from the earlier academic year into ${category.name} ${category.academicYear}`} title="Create all branches from the earlier academic year, with this category's fees">
                            <CopyDownIcon />
                          </button>
                        )}
                      </div>
                      {branches.map((branch) => (
                        <button
                          key={branch.id}
                          type="button"
                          onClick={() => onSelect(branch.id)}
                          aria-current={branch.id === selectedId}
                          className="flex w-full items-baseline gap-2.5 border-b border-l-[3px] border-b-line border-l-transparent py-1.5 pl-7 pr-3 text-left hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                        >
                          <span className="min-w-0 flex-1">{branch.name}</span>
                          {branch.academicYear > 0 && <span className="text-xs text-muted">{branch.academicYear}</span>}
                          <span className="font-mono text-xs text-muted">{branch.code}</span>
                        </button>
                      ))}
                      {branches.length === 0 && <p className="py-1.5 pl-7 text-[12.5px] text-muted">No branches yet.</p>}
                    </div>
                  );
                })}
              {open && categories.length === 0 && <p className="py-1.5 pl-7 text-[12.5px] text-muted">No categories yet.</p>}
            </div>
          );
        })}
      </div>
    </>
  );
}
