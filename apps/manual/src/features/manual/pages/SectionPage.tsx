import { Link, useOutletContext, useParams } from 'react-router-dom';
import { Panel, PanelHead } from '@/components/ui/Panel';
import { Loading } from '@/components/ui/State';
import type { Section } from '@shared/types';

export default function SectionPage() {
  const { slug } = useParams();
  const sections = useOutletContext<Section[] | undefined>();
  const s = sections?.find((x) => x.slug === slug);
  if (!sections) return <Panel><Loading /></Panel>;
  if (!s) return <Panel><div className="p-4">This menu was not found. <Link to="/" className="text-brand-2 underline">Go home</Link></div></Panel>;
  return (
    <Panel>
      <PanelHead title={s.title} />
      <div className="p-4">
        <p className="mb-3 text-muted">{s.summary} Choose a topic from the list on the left.</p>
        <ul>
          {s.articles.map((a) => (
            <li key={a.id} className="py-1">
              <Link to={`/a/${a.slug}`} className="text-brand-2 hover:underline">{a.title}</Link> <span className="text-muted">{a.summary}</span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
