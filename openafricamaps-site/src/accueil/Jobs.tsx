'use client';

import { useRef } from 'react';
import { gsap, MOVES, useGSAP } from './motion';
import type { HomeTexts } from './texts';

/** The trades are the stops of a round: the point goes from one to the next. */
export function Jobs({ t }: { t: HomeTexts['jobs'] }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOVES, () => {
        const list = root.current!.querySelector('.jobs')!;
        const ride = { trigger: list, start: 'top 60%', end: 'bottom 60%', scrub: 0.4 };
        gsap.fromTo('.jobs-done', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: ride });
        gsap.fromTo('.jobs-point', { top: '0%' }, { top: '100%', ease: 'none', scrollTrigger: ride });
        for (const job of gsap.utils.toArray<HTMLElement>('.jobs li')) {
          gsap.fromTo(job, { opacity: 0.3 }, { opacity: 1, duration: 0.3, scrollTrigger: { trigger: job, start: 'top 62%', toggleActions: 'play none none reverse' } });
        }
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} id="jobs" className="section" data-tone="night">
      <div className="section-head"><h2>{t.title}</h2></div>
      <div className="jobs">
        <span className="jobs-road" aria-hidden /><span className="jobs-done" aria-hidden /><span className="jobs-point" aria-hidden />
        <ul>
          {t.list.map(([title, sector, text]) => (
            <li key={title}>
              <h3>{title}</h3>
              <div><p className="sector">{sector}</p><p>{text}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
