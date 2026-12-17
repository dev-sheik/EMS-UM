import type { ArticleVideo } from '@shared/types';

/** One recorded walk-through. Files load only when played (preload="metadata"). */
export function VideoPlayer({ video }: { video: ArticleVideo }) {
  return (
    <figure className="max-w-[52rem]">
      <video className="w-full rounded border border-line bg-black" controls preload="metadata" src={video.url}>
        Your browser cannot play this video. <a href={video.url}>Download it</a>.
      </video>
      <figcaption className="mt-1.5 text-muted"><strong className="text-fg">{video.title}</strong>{video.description && <> · {video.description}</>}</figcaption>
    </figure>
  );
}
