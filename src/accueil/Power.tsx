'use client';

import { useRef, useState } from 'react';
import { FACTS } from './facts';
import { gsap, MOVES, ScrollTrigger, useGSAP } from './motion';
import answers from './puissance.json';
import { Reveal } from './Reveal';

type Spot = number[];
const km = (metres: number) => `${(metres / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;
const { around, address, along, zone, ride, car, steps, riders, tour, team, fence, reach, trace, client, shop, centre } = answers;
const quickest = riders.find((rider) => rider.best)!;

const Dot = ({ at, main }: { at: Spot; main?: boolean }) => <circle data-point className={main ? 'dot is-main' : 'dot'} cx={at[0]} cy={at[1]} />;

/** Each drawing is an answer of the service: see scripts/puissance.mjs. */
const QUESTIONS = [
  {
    title: 'Trouver autour de soi',
    text: `${around.count} restaurants, cafés et bars à moins de 2 km du centre.`,
    page: 'places', api: 'Places API', call: 'GET /v1/places',
    drawing: <>{around.points.map((at, i) => <Dot key={i} at={at} />)}<Dot at={centre} main /></>,
  },
  {
    title: 'Tracer un trajet',
    text: `${km(ride.metres)} à moto, ${km(car.metres)} en voiture, pour la même arrivée.`,
    page: 'directions', api: 'Directions API', call: 'GET /v1/routes/directions',
    drawing: <><path data-draw className="line is-quiet" d={car.line} /><path data-draw className="line" d={ride.line} /><Dot at={shop} /><Dot at={client} main /></>,
  },
  {
    title: 'Guider à la voix',
    text: `« ${steps.at(-2)!.text}. »`,
    page: 'navigation', api: 'Navigation API', call: 'GET /v1/routes/navigation',
    drawing: <><path data-draw className="line" d={ride.line} />{steps.map(({ at }, i) => <Dot key={i} at={at} />)}</>,
  },
  {
    title: 'Envoyer le plus proche',
    text: `Cinq motos, un client. La plus rapide arrive en ${minutes(quickest.seconds)}.`,
    page: 'distance-matrix', api: 'Distance Matrix API', call: 'GET /v1/routes/matrix',
    drawing: <>
      {riders.map(({ at, best }, i) => <path key={i} data-draw className={best ? 'line' : 'line is-quiet is-thin'} d={`M${at.join(' ')}L${client.join(' ')}`} />)}
      {riders.map(({ at, seconds, best }, i) => (
        <g key={i}><Dot at={at} main={best} /><text data-in x={at[0]} y={at[1] - 26} textAnchor="middle">{minutes(seconds)}</text></g>
      ))}
      <Dot at={client} main />
    </>,
  },
  {
    title: 'Ordonner une tournée',
    text: `${km(tour.writtenMetres)} dans l’ordre écrit, ${km(tour.metres)} dans le meilleur ordre.`,
    page: 'route-optimization', api: 'Route Optimization API', call: 'POST /v1/routes/optimize',
    drawing: <>
      <path data-draw className="line" d={tour.line} />
      {tour.stops.map(({ at, order }) => (
        <g key={order} data-point><circle className="stop" cx={at[0]} cy={at[1]} /><text className="stop-number" x={at[0]} y={at[1]} textAnchor="middle" dominantBaseline="central">{order + 1}</text></g>
      ))}
    </>,
  },
  {
    title: 'Partager entre deux motos',
    text: `Dix clients, deux livreurs : ${minutes(team[0].seconds)} et ${minutes(team[1].seconds)} de route chacun, retour compris.`,
    page: 'route-optimization', api: 'Route Optimization API', call: 'POST /v1/routes/optimize/fleet',
    drawing: <>
      {team.map(({ line }, i) => <path key={i} data-draw className={i ? 'line is-quiet' : 'line'} d={line} />)}
      {team.map(({ stops, start }, i) => <g key={i}>{stops.map((at, j) => <Dot key={j} at={at} />)}<Dot at={start} main /></g>)}
    </>,
  },
  {
    title: 'Voir jusqu’où on va',
    text: 'Tout ce qu’on atteint à moto en 3, 5 et 7 minutes depuis le centre.',
    page: 'isochrone', api: 'Isochrone API', call: 'GET /v1/routes/isochrone',
    drawing: <>{reach.map((area) => <path key={area.minutes} data-draw className="zone" d={area.line} />)}<Dot at={centre} main /></>,
  },
  {
    title: 'Savoir qui est dans la zone',
    text: `${fence.clients.filter(({ inside }) => inside).length} clients sur ${fence.clients.length} dans la zone de livraison. Un cercle, un quartier ou votre propre dessin.`,
    page: 'geofencing', api: 'Geofencing API', call: 'POST /v1/regions/geofence',
    drawing: <><circle data-draw className="zone" cx={centre[0]} cy={centre[1]} r={fence.radius} />{fence.clients.map(({ at, inside }, i) => <Dot key={i} at={at} main={inside} />)}</>,
  },
  {
    title: 'Chercher sur la route',
    text: `${along.count} commerces à moins de 200 m du trajet.`,
    page: 'places', api: 'Places API', call: 'POST /v1/places/along-route',
    drawing: <><path data-draw className="line is-quiet" d={ride.line} />{along.points.map((at, i) => <Dot key={i} at={at} main />)}</>,
  },
  {
    title: 'Nettoyer une trace GPS',
    text: `${trace.points.length} points d’exemple qui tremblent deviennent un trajet de ${km(trace.metres)}.`,
    page: 'roads', api: 'Roads API', call: 'POST /v1/routes/map-matching',
    drawing: <><path data-draw className="line" d={trace.line} />{trace.points.map((at, i) => <Dot key={i} at={at} />)}</>,
  },
  {
    title: 'Compter un quartier',
    text: `${zone.total} lieux dans ce cercle de 1,5 km, comptés par type.`,
    page: 'places', api: 'Places API', call: 'POST /v1/places/aggregate',
    drawing: <>
      <circle data-draw className="zone" cx={centre[0]} cy={centre[1]} r={zone.radius} />
      <text data-in className="figure" x={centre[0]} y={centre[1]} textAnchor="middle" dominantBaseline="central">{zone.total}</text>
    </>,
  },
  {
    title: 'Expliquer un endroit',
    text: `« ${address.text} »`,
    page: 'geocoding', api: 'Geocoding API', call: 'GET /v1/places/geocode/reverse',
    drawing: <>
      <circle data-point className="halo" cx={client[0]} cy={client[1]} r="60" />
      <Dot at={client} main />
      <text data-in x={client[0] + 60} y={client[1] - 84} textAnchor="end">Marché de Bougouba</text>
    </>,
  },
];

const ALSO = [
  'Compléter une adresse pendant la frappe', 'Annoncer l’heure d’arrivée', 'Éviter les péages et les pistes', 'Situer cent adresses d’un coup',
  'Régions, cercles, communes et quartiers', 'Codes courts Plus Codes', 'Image de carte pour un reçu ou un message', 'L’heure qu’il est chez votre client',
  `Carte et recherche d’une ville sans connexion, ${FACTS.offlinePack}`, 'Vos propres lieux sur la carte', 'Vitesses apprises de vos véhicules', 'Clés d’accès et suivi des demandes',
];

/** Scrolling asks the questions one after the other, over the same map. */
export function Power() {
  const track = useRef<HTMLDivElement>(null);
  const drawing = useRef<SVGGElement>(null);
  const [shown, setShown] = useState(0);

  useGSAP(() => {
    ScrollTrigger.create({
      trigger: track.current, start: 'top top', end: 'bottom bottom',
      onUpdate: ({ progress }) => setShown(Math.min(QUESTIONS.length - 1, Math.floor(progress * QUESTIONS.length))),
    });
  });

  useGSAP(
    () => {
      gsap.matchMedia().add(MOVES, () => {
        const all = (name: string) => drawing.current!.querySelectorAll(`[data-${name}]`);
        const story = gsap.timeline();
        if (all('draw').length) story.from(all('draw'), { drawSVG: 0, duration: 0.9, stagger: 0.08, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0);
        if (all('point').length) story.from(all('point'), { scale: 0, transformOrigin: '50% 50%', duration: 0.35, stagger: { amount: 0.6 }, ease: 'power3.out' }, 0.1);
        if (all('in').length) story.from(all('in'), { autoAlpha: 0, duration: 0.4 }, 0.55);
      });
    },
    { dependencies: [shown], revertOnUpdate: true },
  );

  const goTo = (index: number) => {
    const { top, height } = track.current!.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + top + ((height - window.innerHeight) * (index + 0.5)) / QUESTIONS.length });
  };

  return (
    <section id="puissance" className="power" data-tone="night">
      <Reveal className="section-head power-head">
        <h2 data-in>Douze questions, une seule plateforme.</h2>
        <p data-in>Chaque dessin est une vraie réponse du service. L’exemple est à Bamako ; les demandes sont les mêmes pour tout pays installé.</p>
      </Reveal>
      <div ref={track} className="power-track">
        <div className="power-view">
          <div className="power-map" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- A drawing, already as light as it can be. */}
            <img src="/donnees/bamako.svg" alt="" loading="lazy" width={answers.view[0]} height={answers.view[1]} />
            <svg viewBox={`0 0 ${answers.view.join(' ')}`}><g key={shown} ref={drawing}>{QUESTIONS[shown].drawing}</g></svg>
          </div>
          <ol className="questions">
            {QUESTIONS.map(({ title, text, page, api, call }, i) => (
              <li key={title} className={i === shown ? 'is-shown' : ''}>
                <h3><button type="button" aria-current={i === shown ? 'step' : undefined} onClick={() => goTo(i)}>{title}</button></h3>
                <div className="answer" inert={i !== shown}><div><p>{text}</p><a href={`/docs/${page}`}>{api}</a><code>{call}</code></div></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <Reveal className="also">
        <h3 data-in>Et encore, dans la même installation</h3>
        <ul>{ALSO.map((text) => <li key={text} data-in>{text}</li>)}</ul>
      </Reveal>
    </section>
  );
}
