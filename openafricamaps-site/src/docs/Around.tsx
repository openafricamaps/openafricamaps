import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { Lang } from '@/langue';
import { docsHref, menuIn } from './pages';
import { DOCS } from './texts';

/** The pages before and after this one, in the order of the menu and of the tabs. */
export function Around({ lang, slug }: { lang: Lang; slug: string }) {
  const pages = menuIn(lang).flatMap(({ entries }) => entries.flatMap(({ tabs = [], ...entry }) => [entry, ...tabs]));
  const at = pages.findIndex(({ href }) => href === docsHref(lang, slug));
  const { previous, next } = DOCS[lang].footer;
  const [before, after] = [pages[at - 1], pages[at + 1]];
  return (
    <nav className="around" aria-label={`${previous}, ${next}`}>
      {before && <Link href={before.href} rel="prev"><small>{previous}</small><span><ArrowLeft size={15} aria-hidden />{before.name}</span></Link>}
      {after && <Link href={after.href} rel="next"><small>{next}</small><span>{after.name}<ArrowRight size={15} aria-hidden /></span></Link>}
    </nav>
  );
}
