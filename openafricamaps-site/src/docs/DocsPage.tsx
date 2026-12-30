import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { type Lang, LANGS } from '@/langue';
import { ApiPage } from './ApiPage';
import { GuidePage } from './GuidePage';
import { apisIn, docsHref, familiesIn, twin, WRITTEN } from './pages';
import { Around } from './Around';

export type DocsProps = { params: Promise<{ page: string }> };

/** The same page in each language, for the search engines. */
export const alternates = (lang: Lang, slug = ''): Metadata['alternates'] => ({
  canonical: docsHref(lang, slug),
  languages: { ...Object.fromEntries(LANGS.map((to) => [to, docsHref(to, twin(lang, to, slug))])), 'x-default': docsHref('en', twin(lang, 'en', slug)) },
});

export function pageMetadata(lang: Lang, slug: string): Metadata {
  const api = apisIn(lang).find((item) => item.slug === slug);
  const guide = WRITTEN.find((item) => item.slug[lang] === slug);
  return { title: api?.name ?? guide?.name[lang], description: api?.lead ?? guide?.text[lang], alternates: alternates(lang, slug) };
}

export function DocsPage({ lang, slug }: { lang: Lang; slug: string }) {
  const family = familiesIn(lang).find(({ apis }) => apis.some((api) => api.slug === slug));
  if (!family && !WRITTEN.some((guide) => guide.slug[lang] === slug)) notFound();
  return (
    <>
      {family ? <ApiPage lang={lang} api={family.apis.find((api) => api.slug === slug)!} family={family.name} /> : <GuidePage lang={lang} slug={slug} />}
      <Around lang={lang} slug={slug} />
    </>
  );
}
