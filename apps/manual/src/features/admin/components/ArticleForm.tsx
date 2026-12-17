import { useState, type FormEvent } from 'react';
import { articleInputSchema, type ArticleInput } from '@shared/schemas';
import type { ArticleVideo, Section } from '@shared/types';
import { Markdown } from '@/components/Markdown';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Field';
import { Panel, PanelHead } from '@/components/ui/Panel';
import { VideoManager } from './VideoManager';
import { useDeleteArticle, useSaveArticle } from '../hooks';

interface Props {
  id?: number;
  initial: ArticleInput;
  sections: Section[];
  videos?: ArticleVideo[];
  onSaved: (id: number) => void;
  onDeleted: () => void;
}

/** Remounted (via key) whenever another article is opened, so its state always starts fresh. */
export function ArticleForm({ id, initial, sections, videos = [], onSaved, onDeleted }: Props) {
  const [form, setForm] = useState<ArticleInput>(initial);
  const [message, setMessage] = useState('');
  const save = useSaveArticle();
  const del = useDeleteArticle();
  const set = <K extends keyof ArticleInput>(k: K, v: ArticleInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = articleInputSchema.safeParse(form);
    if (!parsed.success) return setMessage(parsed.error.issues[0]?.message ?? 'Please check the form');
    save.mutate({ id, data: parsed.data }, { onSuccess: (r) => { setMessage('Saved'); onSaved(r.id); }, onError: (x) => setMessage(x.message) });
  };
  const remove = () => {
    if (id && confirm(`Delete “${form.title}”? This cannot be undone.`)) del.mutate(id, { onSuccess: onDeleted });
  };

  return (
    <Panel>
      <PanelHead title={id ? 'Edit article' : 'New article'} />
      <form onSubmit={submit} className="grid gap-3 p-4">
        <Field label="Title"><input className={inputClass} required value={form.title} onChange={(e) => set('title', e.target.value)} /></Field>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
          <Field label="Slug (address)"><input className={inputClass} required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={(e) => set('slug', e.target.value)} /></Field>
          <Field label="Code"><input className={inputClass} placeholder="SU-01" value={form.code ?? ''} onChange={(e) => set('code', e.target.value || null)} /></Field>
          <Field label="Menu"><select className={inputClass} value={form.section_id} onChange={(e) => set('section_id', Number(e.target.value))}>{sections.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field>
          <Field label="Order"><input type="number" className={inputClass} value={form.sort_order} onChange={(e) => set('sort_order', Number(e.target.value))} /></Field>
          <Field label="Status"><select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value as ArticleInput['status'])}><option value="draft">Draft (hidden)</option><option value="published">Published</option></select></Field>
        </div>
        <Field label="Summary"><input className={inputClass} maxLength={500} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></Field>
        <div className="grid gap-3 lg:grid-cols-2">
          <Field label="Body (Markdown)"><textarea className={`${inputClass} font-mono text-[13px]`} rows={24} value={form.body} onChange={(e) => set('body', e.target.value)} /></Field>
          <div className="grid content-start gap-1 text-xs text-muted">Preview
            <div className="max-h-[34rem] overflow-auto rounded border border-line px-4 py-2 text-sm text-fg"><Markdown source={form.body} /></div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          {id && <Button type="button" variant="danger" onClick={remove}>Delete</Button>}
          <span className="text-muted" role="status">{message}</span>
        </div>
        {id && <VideoManager articleId={id} videos={videos} />}
      </form>
    </Panel>
  );
}
