'use client';

import { useRef } from 'react';
import { POINT } from './Logo';
import { gsap, MOVES, useGSAP } from './motion';

/** The logo again, drawn as a neighbourhood closing around the point. */
export function Closing() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOVES, () => {
        gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 55%', once: true } })
          .from('.closing-point', { scale: 0, transformOrigin: '50% 50%', duration: 0.4, ease: 'power3.out' })
          .from('.closing-outline', { drawSVG: '0%', duration: 1.3, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.15)
          .from('.closing-text > *', { y: 28, autoAlpha: 0, duration: 0.7, stagger: 0.09, ease: 'power3.out' }, 0.5);
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} className="closing" data-tone="night">
      <svg viewBox="0.6 0.5 7 7" aria-hidden>
        <path className="closing-outline" d="M5.75 2.425 6.75 3.5 5.85 6.6 1.95 6.18 1.45 2.75 4.75 1.35Z" fill="none" stroke="currentColor" strokeWidth="0.86" strokeLinejoin="round" />
        <path className="closing-point" d={POINT} fill="#C4502A" />
      </svg>
      <div className="closing-text">
        <h2>Et vous, qu’allez-vous construire ?</h2>
        <p>Ouvrez la carte, cherchez, tracez, organisez. Puis imaginez la même chose dans votre application.</p>
        <a href="/carte" className="button">Essayer la carte</a>
      </div>
    </section>
  );
}
