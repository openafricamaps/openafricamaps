import { FAMILIES } from '@/docs/apis';
import { Reveal } from './Reveal';

export function Families() {
  return (
    <section id="familles" className="section" data-tone="ivory">
      <Reveal className="section-head"><h2 data-in>Quatre familles, une seule adresse.</h2></Reveal>
      <ul className="families">
        {FAMILIES.map(({ id, name, text, apis }) => (
          <li key={id}>
            <Reveal>
              <div><h3 data-in>{name}</h3><p data-in>{text}</p></div>
              <ul data-in>{apis.map(({ slug, name: api }) => <li key={slug}><a href={`/docs/${slug}`}>{api}</a></li>)}</ul>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
