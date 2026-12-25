'use client';

import { useEffect, useRef, useState } from 'react';
import { FACTS } from './facts';
import { gsap, ScrollTrigger, useGSAP } from './motion';
import type { Country, MapScene } from './scene/scene';

const TITLE = ['La', 'plateforme', 'de', 'cartes', 'de', 'l’Afrique.'];
/** How long the camera travels to each step, then stays there. */
const TRAVEL = [1, 1.6, 1.4, 1.2];
const STAY = 0.95;

/** The top of the page: one zoom, from Africa to a street. */
export function Stage() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const bar = useRef<HTMLParagraphElement>(null);
  const scene = useRef<MapScene | null>(null);
  const step = useRef(0);
  const [country, setCountry] = useState<Country | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let left = false;
    const start = async () => {
      const { createScene } = await import('./scene/scene');
      const made = await createScene({
        canvas: canvas.current!,
        light: window.innerWidth < 900,
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onHover: (found, x, y) => {
          setCountry(found);
          if (label.current) label.current.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
        },
        onScale: (text, pixels) => {
          bar.current!.style.width = `${pixels}px`;
          if (bar.current!.textContent !== text) bar.current!.textContent = text;
        },
      });
      if (left) return made.destroy();
      scene.current = made;
      made.goTo(step.current);
      setReady(true);
    };
    // Without WebGL, the still picture stays and the text tells the story.
    start().catch((error) => console.warn('No 3D scene:', error));
    return () => {
      left = true;
      scene.current?.destroy();
      scene.current = null;
    };
  }, []);

  useGSAP(
    () => {
      const captions = gsap.utils.toArray<HTMLElement>('.caption');
      const state = { step: 0 };
      const story = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
        onUpdate: () => {
          step.current = state.step;
          scene.current?.goTo(state.step);
        },
      });
      story.to('.hint', { autoAlpha: 0, duration: 0.15 }, 0.1);
      let at = 0.3;
      TRAVEL.forEach((travel, i) => {
        story.to(captions[i], { autoAlpha: 0, y: -28, duration: 0.25 }, at);
        story.to(state, { step: i + 1, duration: travel, ease: 'sine.inOut' }, at);
        story.fromTo(captions[i + 1], { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.3 }, at + travel - 0.35);
        at += travel + STAY;
      });
      story.to({}, { duration: 0.1 }, at);
      ScrollTrigger.create({ trigger: root.current, start: 'top bottom', end: 'bottom top', onToggle: ({ isActive }) => scene.current?.setRunning(isActive) });
    },
    { scope: root },
  );

  return (
    <section ref={root} className={`stage ${ready ? 'is-ready' : ''}`} data-stage data-tone="night" aria-label="Du continent à la rue">
      <div className="stage-view">
        {/* eslint-disable-next-line @next/next/no-img-element -- A drawing, already as light as it can be. */}
        <img src="/donnees/afrique.svg" alt="" className="stage-still" fetchPriority="high" />
        <canvas ref={canvas} aria-hidden />
        <div className="captions">
          <div className="caption caption-first">
            <h1 aria-label={TITLE.join(' ')}>
              {TITLE.map((word, i) => (
                <span key={i} className="word" aria-hidden><span style={{ animationDelay: `${120 + i * 70}ms` }}>{word}</span></span>
              ))}
            </h1>
            <p className="lead">Chercher, se repérer, guider, organiser une tournée : tout ce qu’il faut pour construire vos applications, sur votre propre serveur.</p>
            <div className="actions">
              <a href="/carte" className="button">Essayer la carte</a>
              <p className="note">Sans compte, dans le navigateur.</p>
            </div>
          </div>
          <div className="caption">
            <h2>Prévue pour {FACTS.countries} pays.<br />Le Mali est prêt.</h2>
            <p>{FACTS.places} lieux et {FACTS.localities} villes, villages et quartiers y sont déjà rangés. Les autres pays s’installent de la même façon, et restent à essayer.</p>
          </div>
          <div className="caption">
            <h2>Elle connaît la ville, rue par rue.</h2>
            <p>Chercher un lieu, compter un quartier, voir ce qu’on atteint en dix minutes : tout part d’OpenStreetMap, la carte que chacun peut compléter.</p>
          </div>
          <div className="caption">
            <h2>Elle descend jusqu’à la rue.</h2>
            <p>Un nom de lieu, une adresse, un point GPS, un code court ou un repère : chacun dit où il est, à sa façon.</p>
          </div>
          <div className="caption">
            <h2>Et elle vous y emmène.</h2>
            <p className="key"><span className="key-ride">{FACTS.motorcycleKm} à moto</span><span className="key-car">{FACTS.carKm} en voiture</span></p>
            <p>Le trajet, l’heure d’arrivée, la voix qui guide, et le meilleur ordre quand il y a plusieurs arrêts.</p>
          </div>
        </div>
        <p ref={bar} className="scale" aria-hidden />
        <p ref={label} className="country" hidden={!country} aria-hidden>
          <strong>{country?.name}</strong>
          <code>oam import {country?.code.toLowerCase()}</code>
        </p>
        <p className="hint" aria-hidden>Défilez : on descend jusqu’à la rue</p>
        <p className="source">© les contributeurs d’OpenStreetMap</p>
      </div>
    </section>
  );
}
