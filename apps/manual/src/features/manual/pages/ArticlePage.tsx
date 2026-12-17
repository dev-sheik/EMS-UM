import { Link, useParams } from 'react-router-dom';
import { Markdown } from '@/components/Markdown';
import { VideoPlayer } from '@/components/VideoPlayer';
import { Panel, PanelHead, SectionBar } from '@/components/ui/Panel';
import { ErrorNote, Loading } from '@/components/ui/State';
import { useArticle } from '../hooks';

export default function ArticlePage() {
  const { slug = '' } = useParams();
  const { data, error, isPending } = useArticle(slug);
  if (isPending) return <Panel><Loading /></Panel>;
  if (error || !data) return <Panel><ErrorNote message={`${error?.message ?? 'Not found'}`} /><p className="px-4 pb-4"><Link to="/" className="text-brand-2 underline">Back to the manual</Link></p></Panel>;
  return (
    <Panel>
      <PanelHead title={data.title} aside={data.code ? <code className="normal-case tracking-normal">{data.code}</code> : undefined} />
      <SectionBar title={data.section_title} aside={`Updated ${data.updated_at} UTC`} />
      {data.videos.length > 0 && (
        <>
          <SectionBar title={data.videos.length > 1 ? 'Watch the videos' : 'Watch the video'} aside="Real EMS screen recording" />
          <div className="grid gap-4 p-4">{data.videos.map((v) => <VideoPlayer key={v.id} video={v} />)}</div>
          <SectionBar title="Step by step" />
        </>
      )}
      <Markdown source={data.body} className="max-w-[52rem] p-4" />
    </Panel>
  );
}
