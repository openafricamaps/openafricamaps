import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

export function State({ t }: { t: HomeTexts['state'] }) {
  return (
    <section id="status" className="section" data-tone="ivory">
      <Reveal className="section-head"><h2 data-in>{t.title}</h2></Reveal>
      <div className="state">
        <Reveal>
          <h3 data-in>{t.works}</h3>
          <ul>{t.working.map((text) => <li key={text} data-in>{text}</li>)}</ul>
        </Reveal>
        <Reveal className="missing">
          <h3 data-in>{t.missing}</h3>
          <ul>{t.waiting.map((text) => <li key={text} data-in>{text}</li>)}</ul>
        </Reveal>
      </div>
    </section>
  );
}
