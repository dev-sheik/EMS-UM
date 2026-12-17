import { useState, type FormEvent } from 'react';
import type { ArticleVideo } from '@shared/types';
import { videoInputSchema } from '@shared/schemas';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Field';
import { useAddVideo, useRemoveVideo } from '../hooks';

/** Videos of an existing article. Files go in apps/manual/public/videos (served as /videos/<file>); any https link also works. */
export function VideoManager({ articleId, videos }: { articleId: number; videos: ArticleVideo[] }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const add = useAddVideo();
  const remove = useRemoveVideo();

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const parsed = videoInputSchema.safeParse({ article_id: articleId, title, url, description: '', sort_order: videos.length });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the video details');
    setError('');
    add.mutate(parsed.data, { onSuccess: () => { setTitle(''); setUrl(''); }, onError: (x) => setError(x.message) });
  };

  return (
    <div className="grid gap-2 border-t border-line pt-3">
      <strong>Videos</strong>
      {videos.length === 0 && <span className="text-muted">No video on this article.</span>}
      <ul>
        {videos.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 py-1">
            <span>{v.title} <code className="text-muted">{v.url}</code></span>
            <Button type="button" variant="danger" onClick={() => confirm('Remove this video from the article?') && remove.mutate(v.id)}>Remove</Button>
          </li>
        ))}
      </ul>
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Video title"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="File or link (/videos/name.webm or https://…)"><input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
        <Button type="button" onClick={() => submit()}>Add video</Button>
      </div>
      {error && <p className="text-bad" role="alert">{error}</p>}
    </div>
  );
}
