import { docsHref, familiesIn } from '@/docs/pages';
import type { Lang } from '@/langue';
import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

export function Families({ lang, t }: { lang: Lang; t: HomeTexts['families'] }) {
  return (
    <section id="families" className="section" data-tone="ivory">
      <Reveal className="section-head"><h2 data-in>{t.title}</h2></Reveal>
      <ul className="families">
        {familiesIn(lang).map(({ id, name, text, apis }) => (
          <li key={id}>
            <Reveal>
              <div><h3 data-in>{name}</h3><p data-in>{text}</p></div>
              <ul data-in>{apis.map(({ slug, name: api }) => <li key={slug}><a href={docsHref(lang, slug)}>{api}</a></li>)}</ul>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
