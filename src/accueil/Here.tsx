import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';
import trips from './trips.json';

/** In the order of the texts. */
const DRAWINGS = [<Trips key="trips" />, <Phone key="phone" />, <Market key="market" />, <Address key="address" />];

export function Here({ t }: { t: HomeTexts['here'] }) {
  return (
    <section id="here" className="section" data-tone="ivory">
      <Reveal className="section-head">
        <h2 data-in>{t.title}</h2>
      </Reveal>
      <ol className="problems">
        {t.habits.map(({ title, problem, answer }, i) => (
          <li key={title}>
            <Reveal className="problem">
              <div className="drawing" aria-hidden>{DRAWINGS[i]}</div>
              <div>
                <h3 data-in>{title}</h3>
                <p data-in>{problem}</p>
                <p data-in className="answer">{answer}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Drawing({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 480 300" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}

export const Point = ({ x, y }: { x: number; y: number }) => <circle data-point cx={x} cy={y} r="12" fill="#C4502A" stroke="none" />;

function Market() {
  return (
    <Drawing>
      <g className="faint">
        <path data-draw d="M20 236 460 196M66 292 38 20M208 278 182 14M352 264 330 20M24 122 456 84" />
      </g>
      <path data-draw d="M212 142h96v64h-96zM204 142l12-24h88l12 24zM228 142v-24M248 142v-24M272 142v-24M292 142v-24M244 206v-34h32v34" />
      <path data-in d="M318 118 388 58" className="dashes" />
      <Point x={400} y={48} />
      <text x="366" y="118" className="label">50 m</text>
    </Drawing>
  );
}

/** `/v1/places/address-validation?address=Rue 14, Badalabugu, Bamako` */
function Address() {
  const parts = [{ text: 'Rue 14' }, { text: 'Badalabougou', wrong: 'Badalabugu' }, { text: 'Bamako' }];
  return (
    <Drawing>
      <path data-draw d="M40 58v184" className="faint" />
      {parts.map(({ text, wrong }, i) => {
        const y = 58 + i * 92;
        return (
          <g key={text}>
            {wrong ? <Point x={40} y={y} /> : <circle data-point cx="40" cy={y} r="12" fill="currentColor" stroke="none" />}
            <text data-in x="78" y={y + 11} className="label is-large">{text}</text>
            {wrong && <><text data-in x="332" y={y + 9} className="label is-wrong">{wrong}</text><path data-draw d={`M328 ${y + 2}h108`} stroke="#C4502A" /></>}
          </g>
        );
      })}
    </Drawing>
  );
}

function Trips() {
  return (
    <Drawing>
      <g transform="translate(0 40)">
        <path data-draw d={trips.car} className="faint" strokeWidth="6" />
        <path data-draw d={trips.motorcycle} stroke="#C4502A" strokeWidth="6" />
        <Point x={458} y={85} />
      </g>
      <text x="22" y="222" className="label">Bolibana</text>
      <text x="466" y="168" className="label" textAnchor="end">Bougouba</text>
    </Drawing>
  );
}

function Phone() {
  return (
    <Drawing>
      <rect data-draw x="162" y="14" width="156" height="272" rx="20" />
      <path data-draw d="M222 32h36" />
      <g className="faint"><path data-draw d="M162 112l156-30M162 192l156-26M204 54l14 232M272 54l12 232" /></g>
      <Point x={244} y={140} />
      <path data-draw d="M366 96v-14M388 96v-28M410 96v-42M432 96v-56" />
      <path data-draw d="M356 38l88 66" />
    </Drawing>
  );
}
