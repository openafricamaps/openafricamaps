import Link from 'next/link';
import { Logo } from '@/accueil/Logo';
import { inLang, type Lang } from '@/langue';
import { docsHref, GUIDES } from './pages';
import { DOCS } from './texts';

export function Footer({ lang }: { lang: Lang }) {
  const { tryMap, footer } = DOCS[lang];
  return (
    <footer className="docs-footer">
      <ul>
        <li><a href={inLang(lang, '/')}><Logo size={17} />OpenAfricaMaps</a></li>
        {GUIDES.slice(0, 4).map(({ slug, name }) => <li key={slug.en}><Link href={docsHref(lang, slug[lang])}>{name[lang]}</Link></li>)}
        <li><a href={inLang(lang, '/carte')}>{tryMap}</a></li>
        <li><a href={`${lang === 'en' ? '' : '/fr'}/llms.txt`}>llms.txt</a></li>
      </ul>
      <p>{footer.legal}</p>
    </footer>
  );
}
