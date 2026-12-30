import { ArrowUpRight, BookOpen, Layers, MapPin, Route, Shapes } from 'lucide-react';
import Link from 'next/link';
import type { Lang } from '@/langue';
import { AgentButtons } from './AgentButtons';
import { Code } from './Code';
import { docsHref, familiesIn, GUIDES } from './pages';
import { SdkTabs } from './Sdks';
import { DOCS } from './texts';

const ICONS: Record<string, typeof MapPin> = { maps: Layers, routes: Route, places: MapPin, regions: Shapes };
const FIRST: Record<Lang, string> = {
  en: "const { data } = await oam.search({\n  q: 'pharmacie hamdallaye', // written as people say it\n  near: [12.6392, -8.0028],\n});",
  fr: "const { data } = await oam.search({\n  q: 'pharmacie hamdallaye', // comme les gens le disent\n  near: [12.6392, -8.0028],\n});",
};

export function DocsHome({ lang }: { lang: Lang }) {
  const { home: t, agents, sdks } = DOCS[lang];
  const guide = ({ slug, name, text }: (typeof GUIDES)[number]) => (
    <li key={slug.en}><Link href={docsHref(lang, slug[lang])}><span><strong>{name[lang]}</strong><small>{text[lang]}</small></span><ArrowUpRight size={16} aria-hidden /></Link></li>
  );
  return (
    <div className="docs-home">
      <header className="page-head">
        <h1>{t.title}</h1>
        <p className="lead">{t.lead}</p>
      </header>

      <section>
        <h2>{t.start}</h2>
        <ul className="rows">{GUIDES.slice(0, 3).map(guide)}</ul>
      </section>

      <section>
        <h2>{sdks.title}</h2>
        <SdkTabs lang={lang} />
      </section>

      <section id="agents">
        <h2>{t.agents}</h2>
        <p>{t.agentsText}</p>
        <AgentButtons lang={lang} t={agents} />
      </section>

      <section>
        <h2>{t.categories}</h2>
        <ul className="cards">
          {familiesIn(lang).map(({ id, name, text, apis }) => {
            const Icon = ICONS[id];
            return (
              <li key={id} id={id}>
                <Icon size={18} aria-hidden />
                <h3>{name}</h3>
                <p>{text}</p>
                <ul>{apis.map((api) => <li key={api.slug}><Link href={docsHref(lang, api.slug)}>{api.name}</Link></li>)}</ul>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2>{t.example}</h2>
        <Code lang={lang} code={FIRST[lang]} label={t.exampleLabel} />
      </section>

      <section>
        <h2><BookOpen size={17} aria-hidden />{t.more}</h2>
        <ul className="rows">{GUIDES.slice(3).map(guide)}</ul>
      </section>
    </div>
  );
}
