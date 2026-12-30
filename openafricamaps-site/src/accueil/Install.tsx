import Link from 'next/link';
import { REPOSITORY } from '@/docs/addresses';
import { AgentButtons } from '@/docs/AgentButtons';
import { DOCS } from '@/docs/texts';
import { GitHubMark } from '@/GitHubMark';
import { inLang, type Lang } from '@/langue';
import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

export function Install({ lang, t, code }: { lang: Lang; t: HomeTexts['install']; code: string }) {
  return (
    <section id="install" className="section install" data-tone="night">
      <Reveal className="install-text">
        <h2 data-in>{t.title}</h2>
        {t.texts.map((text) => <p key={text} data-in>{text}</p>)}
        <p data-in className="actions"><Link href={inLang(lang, '/docs')} className="button">{t.docs}</Link><a href={REPOSITORY} className="button button-quiet button-code"><GitHubMark />{code}</a></p>
      </Reveal>
      <Reveal className="terminal">
        <pre tabIndex={0} aria-label={t.example}>
          <code>
            <span data-in className="command">./scripts/install.sh ml</span>
            {'\n\n'}
            <span data-in className="command">curl &quot;localhost:3005/v1/routes/optimize?mode=motorcycle&amp;roundtrip=true&amp;waypoints=12.6392,-8.0028;12.6552,-7.9602;12.6585,-7.9905;12.6430,-7.9560&quot;</span>
            {'\n\n'}
            <span data-in>{'{\n  "route": {\n'}</span>
            <span data-in className="bright">{'    "distanceMeters": 17093,\n    "durationSeconds": 1615\n'}</span>
            <span data-in>{'  },\n'}</span>
            <span data-in className="bright">{'  "waypointOrder": [0, 3, 1, 2]\n'}</span>
            <span data-in>{'}'}</span>
          </code>
        </pre>
        <p className="note">{t.note}</p>
      </Reveal>
      <Reveal className="install-agents">
        <div data-in><h3>{t.agents}</h3><p>{t.agentsText}</p></div>
        <div data-in><AgentButtons lang={lang} t={DOCS[lang].agents} /></div>
      </Reveal>
    </section>
  );
}
