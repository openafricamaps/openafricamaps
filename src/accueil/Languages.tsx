'use client';

import { useRef, useState } from 'react';
import type { Lang } from '@/langue';
import { TURNS } from './facts';
import { gsap, MOVES, SplitText, useGSAP } from './motion';
import type { HomeTexts } from './texts';

export function Languages({ lang, t }: { lang: Lang; t: HomeTexts['languages'] }) {
  const [code, setCode] = useState<string>(lang);
  const text = useRef<HTMLParagraphElement>(null);
  const first = useRef(true);
  const turn = TURNS.find((item) => item.code === code)!;

  useGSAP(
    () => {
      if (first.current) {
        first.current = false;
        return;
      }
      gsap.matchMedia().add(MOVES, () => {
        const split = SplitText.create(text.current, { type: 'words', aria: 'auto' });
        gsap.from(split.words, { y: 22, autoAlpha: 0, duration: 0.45, stagger: 0.03, ease: 'power3.out' });
        return () => split.revert();
      });
    },
    { dependencies: [code], revertOnUpdate: true },
  );

  return (
    <section id="languages" className="section languages" data-tone="ivory">
      <h2>{t.title}</h2>
      <div className="choices" role="group" aria-label={t.label}>
        {TURNS.map((item) => (
          <button key={item.code} type="button" lang={item.code} aria-pressed={item.code === code} onClick={() => setCode(item.code)}>{item.label}</button>
        ))}
      </div>
      <div aria-live="polite">
        <p key={code} ref={text} className="spoken" lang={code} dir={code === 'ar' ? 'rtl' : 'ltr'}>{turn.text}</p>
      </div>
      <p className="under">{t.text}</p>
    </section>
  );
}
