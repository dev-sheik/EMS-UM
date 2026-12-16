import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionRail, type RailAction } from './ActionRail';

interface Props {
  /** Remembers the collapsed state per screen in the browser. */
  storageKey: string;
  listTitle: string;
  listCount?: number;
  /** Buttons in the list header, such as "New user". */
  listActions?: ReactNode;
  /** The list, tree or table shown in the left panel. */
  list: ReactNode;
  detailTitle?: string;
  /** Small status text in the detail header, such as "EDITING". */
  detailStatus?: ReactNode;
  /** Buttons in the detail header, such as Save and Cancel. */
  detailActions?: ReactNode;
  /** Moves the cursor to the first field of the detail form each time this value changes (ignored when null). Pass the "new record" selection. */
  focusFirstOn?: unknown;
  /** Buttons for the slim panel on the left edge (Excel import / export and the like). Leave out for none. */
  rail?: RailAction[];
  /** The detail form shown in the right panel. */
  children: ReactNode;
}

/** EDITING (unsaved changes) shows in amber so it is noticed; SAVED shows in green. */
export function StatusBadge({ children }: Readonly<{ children: ReactNode }>) {
  const tone =
    children === 'EDITING'
      ? 'border-warn bg-warn-bg text-warn'
      : children === 'SAVED'
        ? 'border-ok bg-ok-bg text-ok'
        : 'border-line bg-surface text-muted';
  return (
    <span role="status" className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-widest ${tone}`}>
      {children === 'EDITING' && <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-warn" />}
      {children}
    </span>
  );
}

function readCollapsed(key: string): boolean {
  try {
    return localStorage.getItem(`ems:list-collapsed:${key}`) === '1';
  } catch {
    return false;
  }
}

/**
 * Shared two-panel layout: a collapsible list on the left and the detail on the right.
 * Collapsing the list gives the detail the full width, so wide forms need no sideways scrolling.
 */
export function MasterDetail({
  storageKey,
  listTitle,
  listCount,
  listActions,
  list,
  detailTitle = 'Details',
  detailStatus,
  detailActions,
  focusFirstOn = null,
  rail = [],
  children,
}: Props) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(storageKey));
  const detailBody = useRef<HTMLDivElement>(null);

  // When a new record is started, put the cursor in its first field (text, number, date or drop-down).
  useEffect(() => {
    if (focusFirstOn === null) return;
    const first = detailBody.current?.querySelector<HTMLElement>(
      'input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
    );
    first?.focus();
  }, [focusFirstOn]);

  const toggle = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem(`ems:list-collapsed:${storageKey}`, value ? '0' : '1');
      } catch {
        // Storage can be unavailable; the layout still works for this visit.
      }
      return !value;
    });
  };

  const head =
    'flex min-h-9 items-center gap-2 border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg';

  return (
    <div
      className={`grid items-start gap-3 transition-[grid-template-columns] duration-200 motion-reduce:transition-none lg:h-full lg:items-stretch lg:grid-rows-[minmax(0,1fr)] ${rail.length > 0 ? 'lg:pl-12' : ''} ${
        collapsed ? 'lg:grid-cols-[46px_minmax(0,1fr)]' : 'lg:grid-cols-[380px_minmax(0,1fr)]'
      }`}
    >
      <aside
        aria-label={listTitle}
        className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full"
      >
        <div className={`${head} ${collapsed ? 'lg:flex-col lg:px-1 lg:py-2' : ''} rounded-t`}>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand list' : 'Collapse list'}
            className={`grid size-7 shrink-0 place-items-center rounded border border-transparent hover:border-line hover:bg-surface ${collapsed ? 'lg:order-first' : 'order-last'}`}
          >
            {collapsed ? '»' : '«'}
          </button>
          <span className={collapsed ? 'lg:mt-2 lg:[writing-mode:vertical-rl]' : ''}>
            {listTitle}
            {listCount === undefined ? '' : ` (${listCount})`}
          </span>
          <span className={`flex-1 ${collapsed ? 'lg:hidden' : ''}`} />
          <span className={`flex shrink-0 items-center gap-1.5 normal-case tracking-normal ${collapsed ? 'lg:hidden' : ''}`}>
            {listActions}
          </span>
        </div>
        <div className={`relative min-h-0 lg:flex-1 lg:overflow-y-auto ${collapsed ? 'lg:hidden' : ''}`}>{list}</div>
      </aside>

      <section aria-label={detailTitle} className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
        <div className={`${head} rounded-t`}>
          <span>{detailTitle}</span>
          <span className="flex-1" />
          {detailStatus && <StatusBadge>{detailStatus}</StatusBadge>}
          <span className="flex gap-2 normal-case tracking-normal">{detailActions}</span>
        </div>
        <div ref={detailBody} className="relative min-h-0 pb-2 lg:flex-1 lg:overflow-y-auto">{children}</div>
      </section>
      <ActionRail actions={rail} />
    </div>
  );
}

/** A tinted section bar inside the detail panel, like the headings on the existing screens. */
export function SectionBar({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mt-3.5 flex items-center gap-2 border-y border-line bg-tint px-3.5 py-1.5 text-[12.5px] font-semibold tracking-wide text-tint-fg first:mt-0 first:border-t-0">
      <span className="flex-1">{children}</span>
      {aside && <span className="font-normal opacity-85">{aside}</span>}
    </div>
  );
}
