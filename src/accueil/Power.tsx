'use client';

import { useRef, useState } from 'react';
import { inLang, type Lang } from '@/langue';
import { gsap, MOVES, ScrollTrigger, useGSAP } from './motion';
import answers from './puissance.json';
import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

type Spot = number[];
const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;
const { around, along, zone, ride, car, steps, riders, tour, team, fence, reach, trace, client, shop, centre } = answers;

const Dot = ({ at, main }: { at: Spot; main?: boolean }) => <circle data-point className={main ? 'dot is-main' : 'dot'} cx={at[0]} cy={at[1]} />;

/** Each drawing is an answer of the service: see scripts/puissance.mjs. Its words are in texts.ts, in the same order. */
const QUESTIONS = [
  {
    page: 'places', api: 'Places API', call: 'GET /v1/places',
    drawing: <>{around.points.map((at, i) => <Dot key={i} at={at} />)}<Dot at={centre} main /></>,
  },
  {
    page: 'directions', api: 'Directions API', call: 'GET /v1/routes/directions',
    drawing: <><path data-draw className="line is-quiet" d={car.line} /><path data-draw className="line" d={ride.line} /><Dot at={shop} /><Dot at={client} main /></>,
  },
  {
    page: 'navigation', api: 'Navigation API', call: 'GET /v1/routes/navigation',
    drawing: <><path data-draw className="line" d={ride.line} />{steps.map(({ at }, i) => <Dot key={i} at={at} />)}</>,
  },
  {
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
    page: 'route-optimization', api: 'Route Optimization API', call: 'POST /v1/routes/optimize',
    drawing: <>
      <path data-draw className="line" d={tour.line} />
      {tour.stops.map(({ at, order }) => (
        <g key={order} data-point><circle className="stop" cx={at[0]} cy={at[1]} /><text className="stop-number" x={at[0]} y={at[1]} textAnchor="middle" dominantBaseline="central">{order + 1}</text></g>
      ))}
    </>,
  },
  {
    page: 'route-optimization', api: 'Route Optimization API', call: 'POST /v1/routes/optimize/fleet',
    drawing: <>
      {team.map(({ line }, i) => <path key={i} data-draw className={i ? 'line is-quiet' : 'line'} d={line} />)}
      {team.map(({ stops, start }, i) => <g key={i}>{stops.map((at, j) => <Dot key={j} at={at} />)}<Dot at={start} main /></g>)}
    </>,
  },
  {
    page: 'isochrone', api: 'Isochrone API', call: 'GET /v1/routes/isochrone',
    drawing: <>{reach.map((area) => <path key={area.minutes} data-draw className="zone" d={area.line} />)}<Dot at={centre} main /></>,
  },
  {
    page: 'geofencing', api: 'Geofencing API', call: 'POST /v1/regions/geofence',
    drawing: <><circle data-draw className="zone" cx={centre[0]} cy={centre[1]} r={fence.radius} />{fence.clients.map(({ at, inside }, i) => <Dot key={i} at={at} main={inside} />)}</>,
  },
  {
    page: 'places', api: 'Places API', call: 'POST /v1/places/along-route',
    drawing: <><path data-draw className="line is-quiet" d={ride.line} />{along.points.map((at, i) => <Dot key={i} at={at} main />)}</>,
  },
  {
    page: 'roads', api: 'Roads API', call: 'POST /v1/routes/map-matching',
    drawing: <><path data-draw className="line" d={trace.line} />{trace.points.map((at, i) => <Dot key={i} at={at} />)}</>,
  },
  {
    page: 'places', api: 'Places API', call: 'POST /v1/places/aggregate',
    drawing: <>
      <circle data-draw className="zone" cx={centre[0]} cy={centre[1]} r={zone.radius} />
      <text data-in className="figure" x={centre[0]} y={centre[1]} textAnchor="middle" dominantBaseline="central">{zone.total}</text>
    </>,
  },
  {
    page: 'geocoding', api: 'Geocoding API', call: 'GET /v1/places/geocode/reverse',
    drawing: <>
      <circle data-point className="halo" cx={client[0]} cy={client[1]} r="60" />
      <Dot at={client} main />
      <text data-in x={client[0] + 60} y={client[1] - 84} textAnchor="end">Marché de Bougouba</text>
    </>,
  },
];

/** Scrolling asks the questions one after the other, over the same map. */
export function Power({ lang, t }: { lang: Lang; t: HomeTexts['power'] }) {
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
    <section id="power" className="power" data-tone="night">
      <Reveal className="section-head power-head">
        <h2 data-in>{t.title}</h2>
        <p data-in>{t.text}</p>
      </Reveal>
      <div ref={track} className="power-track">
        <div className="power-view">
          <div className="power-map" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element -- A drawing, already as light as it can be. */}
            <img src="/donnees/bamako.svg" alt="" loading="lazy" width={answers.view[0]} height={answers.view[1]} />
            <svg viewBox={`0 0 ${answers.view.join(' ')}`}><g key={shown} ref={drawing}>{QUESTIONS[shown].drawing}</g></svg>
          </div>
          <ol className="questions">
            {QUESTIONS.map(({ page, api, call }, i) => (
              <li key={call} className={i === shown ? 'is-shown' : ''}>
                <h3><button type="button" aria-current={i === shown ? 'step' : undefined} onClick={() => goTo(i)}>{t.questions[i][0]}</button></h3>
                <div className="answer" inert={i !== shown}><div><p>{t.questions[i][1]}</p><a href={inLang(lang, `/docs/${page}`)}>{api}</a><code>{call}</code></div></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <Reveal className="also">
        <h3 data-in>{t.alsoTitle}</h3>
        <ul>{t.also.map((text) => <li key={text} data-in>{text}</li>)}</ul>
      </Reveal>
    </section>
  );
}
