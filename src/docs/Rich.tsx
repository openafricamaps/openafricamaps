import Link from 'next/link';
import { Fragment } from 'react';

/** Text with `code`, **bold** and [links](/docs). */
export function Rich({ children }: { children: string }) {
  return children.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    return link ? <Link key={i} href={link[2]}>{link[1]}</Link> : <Fragment key={i}>{part}</Fragment>;
  });
}
