import { useState } from 'react';
import type { ArticleInput } from '@shared/schemas';
import { Loading } from '@/components/ui/State';
import { useSections } from '@/features/manual/hooks';
import { ArticleForm } from '../components/ArticleForm';
import { ArticleTree } from '../components/ArticleTree';
import { LoginForm } from '../components/LoginForm';
import { useAdminAuth } from '../auth';
import { useAdminArticle, useAdminArticles } from '../hooks';

const blank = (section_id: number): ArticleInput => ({ section_id, slug: '', code: null, title: '', summary: '', body: '', status: 'draft', sort_order: 0 });

export default function AdminPage() {
  const { token } = useAdminAuth();
  return token ? <Editor /> : <LoginForm />;
}

function Editor() {
  const { signOut } = useAdminAuth();
  const sections = useSections();
  const rows = useAdminArticles();
  const [openId, setOpenId] = useState<number | null>(null);
  const [newIn, setNewIn] = useState<number | null>(null);
  const article = useAdminArticle(openId);

  if (rows.error?.message.includes('admin token')) { signOut(); return null; }
  if (!sections.data || !rows.data) return <Loading />;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[22rem_1fr]">
      <ArticleTree sections={sections.data} rows={rows.data} onOpen={(id) => { setNewIn(null); setOpenId(id); }} onNew={(s) => { setOpenId(null); setNewIn(s); }} onSignOut={signOut} />
      {newIn !== null && <ArticleForm key={`new-${newIn}`} initial={blank(newIn)} sections={sections.data} onSaved={(id) => { setNewIn(null); setOpenId(id); }} onDeleted={() => setNewIn(null)} />}
      {openId !== null && article.data && (
        <ArticleForm key={`${article.data.id}-${article.data.updated_at}`} id={article.data.id} initial={article.data} videos={article.data.videos} sections={sections.data} onSaved={() => undefined} onDeleted={() => setOpenId(null)} />
      )}
      {newIn === null && openId === null && <p className="p-4 text-muted">Choose an article to edit, or press “+ New” beside a menu.</p>}
    </div>
  );
}
