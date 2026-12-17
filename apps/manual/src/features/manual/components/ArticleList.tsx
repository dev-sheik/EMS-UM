import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import type { Section } from '@shared/types';
import { Panel, PanelHead } from '@/components/ui/Panel';
import { inputClass } from '@/components/ui/Field';
import { cn } from '@/lib/cn';

/** Left-hand list of the screens in the open menu, with a filter box (like the Programmes list in EMS). */
export function ArticleList({ section }: { section: Section }) {
  const [filter, setFilter] = useState('');
  const shown = section.articles.filter((a) => `${a.code ?? ''} ${a.title}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <Panel className="lg:sticky lg:top-3">
      <PanelHead title={section.title} />
      <div className="border-b border-line p-3">
        <input className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={`Search ${section.title.toLowerCase()}`} aria-label="Filter the list" />
      </div>
      <ul className="max-h-[calc(100vh-15rem)] overflow-auto">
        {shown.map((a) => (
          <li key={a.id}>
            <NavLink
              to={`/a/${a.slug}`}
              className={({ isActive }) =>
                cn('flex justify-between gap-3 border-b border-line py-2.5 pl-5 pr-3.5 hover:bg-surface-2', isActive && 'border-l-4 border-l-accent bg-sel pl-4 font-semibold')
              }
            >
              <span>{a.title}</span>
              {a.code && <code className="text-muted">{a.code}</code>}
            </NavLink>
          </li>
        ))}
        {shown.length === 0 && <li className="p-4 text-muted">No matches</li>}
      </ul>
    </Panel>
  );
}
