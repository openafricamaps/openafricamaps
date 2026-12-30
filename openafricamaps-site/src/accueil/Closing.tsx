'use client';

import { REPOSITORY } from '@/docs/addresses';
import { GitHubMark } from '@/GitHubMark';
import { inLang, type Lang } from '@/langue';
import { useRef } from 'react';
import { POINT } from './Logo';
import { gsap, MOVES, useGSAP } from './motion';
import type { HomeTexts } from './texts';

/** The logo again, drawn as a neighbourhood closing around the point. */
export function Closing({ lang, t, tryMap, code }: { lang: Lang; t: HomeTexts['closing']; tryMap: string; code: string }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOVES, () => {
        gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 55%', once: true } })
          .from('.closing-point', { scale: 0, transformOrigin: '50% 50%', duration: 0.4, ease: 'power3.out' })
          .from('.closing-outline', { drawSVG: '0%', duration: 1.3, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.15)
          .from('.closing-text > *', { y: 28, opacity: 0, duration: 0.7, stagger: 0.09, ease: 'power3.out' }, 0.5);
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
        <h2>{t.title}</h2>
        <p>{t.text}</p>
        <div className="actions">
          <a href={inLang(lang, '/carte')} className="button">{tryMap}</a>
          <a href={REPOSITORY} className="button button-quiet button-code"><GitHubMark />{code}</a>
        </div>
      </div>
    </section>
  );
}
