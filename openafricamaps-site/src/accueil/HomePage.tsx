import type { Metadata } from 'next';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-code/400.css';
import '@/styles/ui.css';
import './accueil.css';
import { nextCountries } from '@/avis';
import { DOCS } from '@/docs/texts';
import { type Lang } from '@/langue';
import { SITE } from '@/site';
import { Closing } from './Closing';
import { Families } from './Families';
import { Feedback } from './Feedback';
import { Footer } from './Footer';
import { Header } from './Header';
import { Here } from './Here';
import { Install } from './Install';
import { Jobs } from './Jobs';
import { Languages } from './Languages';
import { Power } from './Power';
import { Screens } from './Screens';
import { Stage } from './Stage';
import { State } from './State';
import { homeTexts } from './texts';
import { Vision } from './Vision';

export function homeMetadata(lang: Lang): Metadata {
  const { title, description } = homeTexts(lang);
  return {
    metadataBase: new URL(SITE),
    title,
    description,
    icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
    alternates: { canonical: lang === 'en' ? '/' : '/fr', languages: { en: '/', fr: '/fr', 'x-default': '/' } },
    openGraph: { title: 'OpenAfricaMaps', description, locale: lang === 'en' ? 'en_US' : 'fr_FR', type: 'website', images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'OpenAfricaMaps' }] },
    twitter: { card: 'summary_large_image' },
  };
}

export function HomeShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} data-motion="subtle">
      <body>{children}</body>
    </html>
  );
}

export function HomePage({ lang }: { lang: Lang }) {
  const t = homeTexts(lang);
  return (
    <>
      <Header lang={lang} t={t.header} />
      <main id="content">
        <Stage lang={lang} t={t.stage} lead={t.description} tryMap={t.header.try} agents={DOCS[lang].agents} />
        <Power lang={lang} t={t.power} />
        <Families lang={lang} t={t.families} />
        <Screens lang={lang} t={t.screens} />
        <Jobs t={t.jobs} />
        <Here t={t.here} />
        <Languages lang={lang} t={t.languages} />
        <Vision t={t.vision} />
        <Install lang={lang} t={t.install} code={t.header.code} />
        <State t={t.state} />
        <Feedback t={t.feedback} jobs={t.jobs.list} countries={nextCountries(lang)} />
        <Closing lang={lang} t={t.closing} tryMap={t.header.try} code={t.header.code} />
      </main>
      <Footer lang={lang} t={t.footer} />
    </>
  );
}
