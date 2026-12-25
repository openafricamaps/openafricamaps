import Link from 'next/link';
import { Fragment } from 'react';
import { inLang, type Lang } from '@/langue';

/** Text with `code`, **bold** and [links](/docs), which stay in this language. */
export function Rich({ lang, children }: { lang: Lang; children: string }) {
  return children.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return <Fragment key={i}>{part}</Fragment>;
    // The map has its own frame: the browser loads it.
    return link[2].startsWith('/docs') ? <Link key={i} href={inLang(lang, link[2])}>{link[1]}</Link> : <a key={i} href={link[2]}>{link[1]}</a>;
  });
}
