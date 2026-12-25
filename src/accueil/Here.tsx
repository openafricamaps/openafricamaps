import { FACTS } from './facts';
import { Reveal } from './Reveal';
import trips from './trips.json';

const HABITS = [
  {
    title: 'Une moto n’est pas une voiture.',
    problem: `De Bolibana à Bougouba, elle roule ${FACTS.motorcycleKm}. La voiture en fait ${FACTS.carKm}.`,
    answer: 'La moto a ses propres trajets et ses propres durées. On peut ajouter le tricycle, le camion, le vélo et la marche.',
    drawing: <Trips />,
  },
  {
    title: 'Le réseau coupe au mauvais moment.',
    problem: 'Une carte qui a besoin d’internet s’arrête avec lui, souvent loin du bureau.',
    answer: `La carte et la recherche d’une ville comme Bamako tiennent dans ${FACTS.offlinePack}, gardés dans le téléphone.`,
    drawing: <Phone />,
  },
  {
    title: '« C’est derrière le marché. »',
    problem: 'On explique un endroit avec un repère. Une carte classique, elle, demande un numéro et une rue.',
    answer: 'L’adresse donne le repère le plus proche, la distance et la direction. Le guidage aussi parle avec les repères.',
    drawing: <Market />,
  },
  {
    title: 'Chacun écrit l’adresse à sa façon.',
    problem: '« Rue 14, Badalabugu, Bamako » : une faute, et le livreur part au mauvais endroit.',
    answer: 'Le service vérifie chaque morceau, corrige « Badalabougou », trouve la rue et propose l’adresse propre. À vous de la faire confirmer.',
    drawing: <Address />,
  },
];

export function Here() {
  return (
    <section id="ici" className="section" data-tone="ivory">
      <Reveal className="section-head">
        <h2 data-in>Pensée pour ici, dès la première ligne.</h2>
      </Reveal>
      <ol className="problems">
        {HABITS.map(({ title, problem, answer, drawing }) => (
          <li key={title}>
            <Reveal className="problem">
              <div className="drawing" aria-hidden>{drawing}</div>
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
