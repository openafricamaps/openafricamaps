'use client';

import { useRef } from 'react';
import { gsap, MOVES, SplitText, useGSAP } from './motion';
import { Drawing, Point } from './Here';
import { Reveal } from './Reveal';
import type { HomeTexts } from './texts';

export function Vision({ t }: { t: HomeTexts['vision'] }) {
  const statement = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOVES, () => {
      const split = SplitText.create(statement.current, { type: 'words', aria: 'auto' });
      gsap.fromTo(split.words, { opacity: 0.18 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: statement.current, start: 'top 75%', end: 'bottom 45%', scrub: 0.5 } });
      return () => split.revert();
    });
  });
  return (
    <section id="vision" className="section vision" data-tone="night">
      <h2 ref={statement}>{t.title}</h2>
      <Reveal className="principles">
        <div className="drawing" aria-hidden><Home /></div>
        <div>
        {t.principles.map(([title, text]) => (
          <div key={title} data-in>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
        </div>
      </Reveal>
    </section>
  );
}

function Home() {
  return (
    <Drawing>
      <path data-draw d="M118 60 304 20 398 128 344 266 146 250 98 104Z" strokeWidth="10" />
      <path data-draw d="M196 96h104v36H196zM196 142h104v36H196zM214 114h28M214 160h28" />
      <Point x={248} y={214} />
      <g className="faint"><path data-draw d="M14 118h58M56 102l16 16-16 16M72 202H14M30 186l-16 16 16 16" /></g>
    </Drawing>
  );
}
