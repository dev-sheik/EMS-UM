import { Link } from 'react-router-dom';
import { Panel, PanelHead, SectionBar } from '@/components/ui/Panel';
import { ErrorNote, Loading } from '@/components/ui/State';
import { useSections } from '../hooks';

export default function HomePage() {
  const { data, error, isPending } = useSections();
  return (
    <Panel>
      <PanelHead title="Dashboard" />
      <SectionBar title="Welcome" />
      <div className="p-4">
        <p className="mb-4 text-muted">Simple steps to use the Examination Management System. Choose a menu above, or search the manual.</p>
        {isPending && <Loading />}
        {error && <ErrorNote message={error.message} />}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {data?.map((s) => (
            <div key={s.id} className="rounded border border-line bg-surface-2 px-4 py-3">
              <h3 className="mb-1 font-semibold">
                <Link to={`/s/${s.slug}`} className="text-brand-2 hover:underline">{s.title}</Link>
                <span className="ml-2 rounded-full bg-tint px-2 text-xs text-tint-fg">{s.articles.length}</span>
              </h3>
              <p className="mb-2 text-muted">{s.summary}</p>
              <ul>
                {s.articles.slice(0, 5).map((a) => (
                  <li key={a.id} className="py-0.5"><Link to={`/a/${a.slug}`} className="text-brand-2 hover:underline">{a.title}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
