'use client';

import { useRef, useState } from 'react';
import { TURNS } from './facts';
import { gsap, MOVES, SplitText, useGSAP } from './motion';

export function Languages() {
  const [code, setCode] = useState('fr');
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
    <section id="langues" className="section languages" data-tone="ivory">
      <h2>Elle guide en cinq langues.</h2>
      <div className="choices" role="group" aria-label="Langue du guidage">
        {TURNS.map((item) => (
          <button key={item.code} type="button" lang={item.code} aria-pressed={item.code === code} onClick={() => setCode(item.code)}>{item.label}</button>
        ))}
      </div>
      <div aria-live="polite">
        <p key={code} ref={text} className="spoken" lang={code} dir={code === 'ar' ? 'rtl' : 'ltr'}>{turn.text}</p>
      </div>
      <p className="under">Une vraie consigne, au même endroit du même trajet. Les adresses et la carte changent de langue aussi.</p>
    </section>
  );
}
