import { useState } from 'react';
import type { Section } from '@shared/types';
import type { AdminArticleRow } from '@shared/types';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/Field';
import { Panel, PanelHead } from '@/components/ui/Panel';
import { useCreateSection } from '../hooks';

interface Props {
  sections: Section[];
  rows: AdminArticleRow[];
  onOpen: (id: number) => void;
  onNew: (sectionId: number) => void;
  onSignOut: () => void;
}

export function ArticleTree({ sections, rows, onOpen, onNew, onSignOut }: Props) {
  const [title, setTitle] = useState('');
  const createSection = useCreateSection();

  const add = () => {
    const t = title.trim();
    if (!t) return;
    const slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    createSection.mutate({ slug, title: t, summary: '', sort_order: sections.length }, { onSuccess: () => setTitle('') });
  };

  return (
    <Panel>
      <PanelHead title="Articles" aside={<button className="normal-case tracking-normal underline" onClick={onSignOut}>Sign out</button>} />
      <div className="max-h-[70vh] overflow-auto p-3">
        {sections.map((s) => (
          <div key={s.id} className="mb-3">
            <div className="flex items-center justify-between"><strong>{s.title}</strong><Button onClick={() => onNew(s.id)}>+ New</Button></div>
            <ul className="mt-1 pl-3">
              {rows.filter((r) => r.section_id === s.id).map((r) => (
                <li key={r.id} className="py-0.5">
                  <button className="text-left text-brand-2 hover:underline" onClick={() => onOpen(r.id)}>{r.title}</button>
                  {r.status === 'draft' && <em className="ml-2 text-xs text-warn">draft</em>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="flex gap-2 border-t border-line p-3">
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New menu title" aria-label="New menu title" />
        <Button onClick={add} disabled={createSection.isPending}>Add</Button>
      </div>
      {createSection.error && <p className="px-3 pb-3 text-bad">{createSection.error.message}</p>}
    </Panel>
  );
}
