'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { ScrollTrigger, useGSAP } from './motion';
import { inLang, type Lang } from '@/langue';
import { PICTURES } from './ecrans';
import type { HomeTexts } from './texts';

export function Screens({ lang, t }: { lang: Lang; t: HomeTexts['screens'] }) {
  const list = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState(0);
  useGSAP(() => {
    for (const [i, item] of [...list.current!.children].entries()) {
      ScrollTrigger.create({ trigger: item, start: 'top 55%', end: 'bottom 55%', onToggle: ({ isActive }) => isActive && setShown(i) });
    }
  });
  return (
    <section id="screens" className="section" data-tone="ivory">
      <div className="section-head"><h2>{t.title}</h2></div>
      <div className="screens">
        <ol ref={list}>
          {PICTURES[lang].map(({ small, screen }, i) => (
            <li key={screen} className={i === shown ? 'is-shown' : ''}>
              <Image src={small} alt={t.list[i].alt} sizes="80vw" className="screen-inline" />
              <h3>{t.list[i].title}</h3>
              <p>{t.list[i].text}</p>
              <a href={`${inLang(lang, '/carte')}#/${screen}`}>{t.try}</a>
            </li>
          ))}
        </ol>
        <div className="screen-frame" aria-hidden>
          {PICTURES[lang].map(({ image, screen }, i) => <Image key={screen} src={image} alt="" sizes="60vw" className={i === shown ? 'is-shown' : ''} />)}
        </div>
      </div>
    </section>
  );
}
