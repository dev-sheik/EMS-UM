import { Link, useSearchParams } from 'react-router-dom';
import { Panel, PanelHead, SectionBar } from '@/components/ui/Panel';
import { Empty, ErrorNote, Loading } from '@/components/ui/State';
import { useSearch } from '../hooks';

export default function SearchPage() {
  const q = (useSearchParams()[0].get('q') ?? '').trim();
  const { data, error, isFetching } = useSearch(q);
  return (
    <Panel>
      <PanelHead title="Search" />
      <SectionBar title={`Results for “${q}”`} />
      {q.length < 2 && <Empty text="Type at least 2 letters." />}
      {isFetching && <Loading text="Searching…" />}
      {error && <ErrorNote message={error.message} />}
      {data && data.length === 0 && <Empty text="No results. Try another word, or a module code such as SU-01." />}
      <ul className="p-4">
        {data?.map((a) => (
          <li key={a.id} className="mb-3">
            <Link to={`/a/${a.slug}`} className="text-brand-2 hover:underline">{a.title}</Link> {a.code && <code className="text-muted">{a.code}</code>}
            <p className="text-muted">{a.summary}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
