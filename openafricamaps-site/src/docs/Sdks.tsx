import { AppWindow, BookOpen, Box, Boxes, Bug, CodeXml, Container, History, Package, PackageOpen, Play } from 'lucide-react';
import Link from 'next/link';
import type { Lang } from '@/langue';
import { docsHref, type LinkKind, SDKS, sdkLinks } from './addresses';
import { DOCS } from './texts';

const ICONS: Record<LinkKind, typeof Package> = { package: Package, pub: Box, maven: Container, packagist: Boxes, swiftpm: PackageOpen, code: CodeXml, readme: BookOpen, example: Play, app: AppWindow, changes: History, problem: Bug };

/** One tab for each SDK. Each is a page of its own, with its address: they are links. */
export function SdkTabs({ lang, slug }: { lang: Lang; slug?: string }) {
  const { title, overview } = DOCS[lang].sdks;
  return (
    <nav className="sdk-tabs" aria-label={title}>
      {[{ to: 'sdks', name: overview }, ...SDKS.map((item) => ({ to: item.slug[lang], name: item.tab }))].map(({ to, name }) => (
        <Link key={to} href={docsHref(lang, to)} aria-current={to === slug ? 'page' : undefined}>{name}</Link>
      ))}
    </nav>
  );
}

/** The package, the code and the rest, outside this site. */
export function SdkLinks({ lang, slug }: { lang: Lang; slug: string }) {
  const { links } = DOCS[lang].sdks;
  return (
    <ul className="sdk-links">
      {sdkLinks(slug).map(({ kind, href }) => {
        const Icon = ICONS[kind];
        return <li key={kind}><a href={href}><Icon size={15} aria-hidden />{links[kind]}</a></li>;
      })}
    </ul>
  );
}
