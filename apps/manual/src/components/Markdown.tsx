import { useMemo } from 'react';
import { renderMarkdown } from '@/lib/markdown';

/** Renders editor-written Markdown. The renderer escapes HTML, so this is safe. */
export function Markdown({ source, className = '' }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  return <div className={`prose-manual ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
