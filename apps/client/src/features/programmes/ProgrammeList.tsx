import { useState } from 'react';
import { type ProgrammeNode } from '@ems/shared';
import { askConfirm } from '../../lib/confirm';

interface Props {
  nodes: ProgrammeNode[];
  selectedId: number | null;
  canEdit: boolean;
  onSelect: (id: number) => void;
  /** Start a new node under this parent (null for a new top-level level). */
  onNew: (parentId: number) => void;
  /** Give what is under this record its own details for the academic year on screen. */
  onCopyDown: (id: number) => void;
  /** Every academic year some record has details for, newest first. */
  years: number[];
  /** The academic year on screen: records that only start later are hidden. */
  year: number;
  onYear: (year: number) => void;
}

/** A square with a down arrow: bring down what sits under this record into the academic year on screen. */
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
export function ProgrammeList({ nodes, selectedId, canEdit, onSelect, onNew, onCopyDown, years, year, onYear }: Props) {
  const [search, setSearch] = useState('');
  const [closed, setClosed] = useState<Record<number, boolean>>({});
  const q = search.trim().toLowerCase();

  // A record is in the list from the first academic year it has details for.
  const started = (n: ProgrammeNode) => n.versionYears.length === 0 || (n.versionYears[0] as number) <= year;
  /** The year whose details apply in the year on screen: the newest of this record's own details not later than it. */
  const detailsYear = (n: ProgrammeNode): number | null => n.versionYears.reduce<number | null>((best, y) => (y <= year && (best === null || y > best) ? y : best), null);
  /**
   * Listed in this year only when its details are of the same regulation as what is above it. A category or branch whose
   * newest details are older than its parent's (a new regulation was started above it) stays out until it is brought down.
   */
  const yearOk = (n: ProgrammeNode): boolean => {
    if (n.versionYears.length === 0) return true;
    const mine = detailsYear(n);
    if (mine === null) return false;
    const parent = n.parentId === null ? undefined : nodes.find((x) => x.id === n.parentId);
    // A level belongs to the batches it has its own details for: one made (or cloned) for 2026 does not show in 2027 or 2028.
    // What is under it then follows it, since its details may not be older than the level's.
    if (!parent) return n.versionYears.includes(year);
    const theirs = detailsYear(parent);
    return yearOk(parent) && (theirs === null || mine >= theirs);
  };
  const kids = (parentId: number | null) => nodes.filter((n) => n.parentId === parentId);
  /** The record has its own details for this year, and something under it that is offered but has none for this year yet. */
  const canCopyDown = (n: ProgrammeNode) =>
    n.versionYears.includes(year) && kids(n.id).some((c) => started(c) && c.versionYears.length > 0 && !c.versionYears.includes(year));
  const copyBtn = 'inline-flex items-center rounded border border-line bg-surface px-1.5 py-1 text-fg hover:border-brand-2';
  const visible = (n: ProgrammeNode): boolean => (yearOk(n) && matches(n, q)) || kids(n.id).some(visible);
  const levels = kids(null).filter(visible);

  return (
    <>
      <label htmlFor="programme-batch" className="mx-2 mt-2 block text-xs text-muted">
        Batch
      </label>
      <select
        id="programme-batch"
        value={year}
        onChange={(e) => onYear(Number(e.target.value))}
        className="mx-2 mt-0.5 block w-[calc(100%-1rem)] rounded border border-line bg-surface-2 px-2.5 py-1.5"
      >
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
          const branchCount = kids(level.id).reduce((n, c) => n + kids(c.id).filter(yearOk).length, 0);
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
                </button>
                <span className="text-xs font-normal text-muted">{branchCount} branches</span>
                {canEdit && (
                  <button type="button" onClick={() => onNew(level.id)} className={addBtn} title="Add a category under this level">
                    + category
                  </button>
                )}
                {canEdit && canCopyDown(level) && (
                  <button
                    type="button"
                    onClick={() => void askConfirm(`Give every category under "${level.name}" its own details for ${year}, with this level's fees?`).then((ok) => ok && onCopyDown(level.id))}
                    className={copyBtn}
                    aria-label={`Bring the categories of ${level.name} into ${year}`}
                    title={`Give every category its own details for ${year}, with this level's fees`}
                  >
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
                        </button>
                        {canEdit && (
                          <button type="button" onClick={() => onNew(category.id)} className={addBtn} title="Add a branch under this category">
                            + branch
                          </button>
                        )}
                        {canEdit && canCopyDown(category) && (
                          <button
                            type="button"
                            onClick={() => void askConfirm(`Give every branch under "${category.name}" its own details for ${year}, with this category's fees?`).then((ok) => ok && onCopyDown(category.id))}
                            className={copyBtn}
                            aria-label={`Bring the branches of ${category.name} into ${year}`}
                            title={`Give every branch its own details for ${year}, with this category's fees`}
                          >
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
