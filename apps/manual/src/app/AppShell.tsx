import { useMemo, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { env } from '@/config/env';
import { ArticleList } from '@/features/manual/components/ArticleList';
import { useSections } from '@/features/manual/hooks';
import { inputClass } from '@/components/ui/Field';
import { cn } from '@/lib/cn';

export function AppShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [q, setQ] = useState('');
  const { data: sections } = useSections();

  // The open menu follows the URL: /s/<menu>, or the menu that owns the open article.
  const active = useMemo(() => {
    const [kind, slug] = pathname.split('/').filter(Boolean);
    if (kind === 's') return sections?.find((s) => s.slug === slug);
    if (kind === 'a') return sections?.find((s) => s.articles.some((a) => a.slug === slug));
    return undefined;
  }, [pathname, sections]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  const tab = (isActive: boolean) =>
    cn('border-b-[3px] border-transparent px-4 py-3 font-medium hover:bg-surface-2 hover:text-brand', isActive && 'border-b-accent bg-sel text-brand');

  return (
    <div className="min-h-screen">
      <header className="flex items-center gap-4 border-t-4 border-t-brand border-b border-b-line bg-surface px-4 py-2.5">
        <Link to="/" className="flex items-center gap-3 text-[1.05rem]">
          <span className="rounded bg-accent px-2 py-2 text-[0.8rem] font-semibold text-black">EMS</span>
          <b>Examination Management System</b>
          <span className="text-[0.95rem] text-muted">{env.appName.replace('EMS ', '')}</span>
        </Link>
        <form onSubmit={submit} role="search" className="ml-auto hidden w-[22rem] max-w-[40%] sm:block">
          <input className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the manual…" aria-label="Search the manual" />
        </form>
        <NavLink to="/admin" className="rounded border border-line px-3 py-1.5 text-brand hover:bg-tint">Editor</NavLink>
      </header>
      <nav className="flex overflow-x-auto border-b border-line bg-surface px-2 shadow-sm" aria-label="Manual menus">
        <NavLink to="/" end className={({ isActive }) => tab(isActive)}>Home</NavLink>
        {sections?.map((s) => (
          <NavLink key={s.id} to={`/s/${s.slug}`} className={() => tab(active?.id === s.id)}>{s.title}</NavLink>
        ))}
        <NavLink to="/documents" className={({ isActive }) => tab(isActive)}>Documents</NavLink>
      </nav>
      <main className={cn('grid items-start gap-3 p-3', active && 'lg:grid-cols-[26rem_1fr]')}>
        {active && <ArticleList key={active.id} section={active} />}
        <Outlet context={sections} />
      </main>
    </div>
  );
}
