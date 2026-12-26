'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { AgentMenu } from '@/docs/AgentButtons';
import type { DocsTexts } from '@/docs/texts';
import { inLang, type Lang, LOCALES } from '@/langue';
import { gsap, ScrollTrigger, useGSAP } from './motion';
import type { Country, MapScene } from './scene/scene';
import type { HomeTexts } from './texts';

/** How long the camera travels to each step, then stays there. */
const TRAVEL = [1, 1.6, 1.4, 1.2];
const STAY = 0.95;

/** The top of the page: one zoom, from Africa to a street. */
export function Stage({ lang, t, lead, tryMap, agents }: { lang: Lang; t: HomeTexts['stage']; lead: string; tryMap: string; agents: DocsTexts['agents'] }) {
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
        locale: LOCALES[lang],
        light: window.innerWidth < 900,
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onHover: (found, x, y) => {
          // The file has the French names.
          setCountry(found && lang !== 'fr' ? { ...found, name: new Intl.DisplayNames(lang, { type: 'region' }).of(found.code) ?? found.name } : found);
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
  }, [lang]);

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
    <section ref={root} className={`stage ${ready ? 'is-ready' : ''}`} data-stage data-tone="night" aria-label={t.label}>
      <div className="stage-view">
        {/* eslint-disable-next-line @next/next/no-img-element -- A drawing, already as light as it can be. */}
        <img src="/donnees/afrique.svg" alt="" className="stage-still" fetchPriority="high" />
        <canvas ref={canvas} aria-hidden />
        <div className="captions">
          <div className="caption caption-first">
            <h1 aria-label={t.title}>
              {t.title.split(' ').map((word, i) => (
                <span key={i} className="word" aria-hidden><span style={{ animationDelay: `${120 + i * 70}ms` }}>{word}</span></span>
              ))}
            </h1>
            <p className="lead">{lead}</p>
            <div className="actions">
              <a href={inLang(lang, '/carte')} className="button">{tryMap}</a>
              <AgentMenu lang={lang} t={agents} label={t.agent} note={t.note} />
            </div>
          </div>
          {t.captions.map(({ title, trips, text }) => (
            <div key={title[0]} className="caption">
              <h2>{title.map((line, i) => <Fragment key={line}>{i > 0 && <br />}{line}</Fragment>)}</h2>
              {trips && <p className="key"><span className="key-ride">{trips[0]}</span><span className="key-car">{trips[1]}</span></p>}
              <p>{text}</p>
            </div>
          ))}
        </div>
        <p ref={bar} className="scale" aria-hidden />
        <p ref={label} className="country" hidden={!country} aria-hidden>
          <strong>{country?.name}</strong>
          <code>oam import {country?.code.toLowerCase()}</code>
        </p>
        <p className="hint" aria-hidden>{t.hint}</p>
        <p className="source">{t.source}</p>
      </div>
    </section>
  );
}
