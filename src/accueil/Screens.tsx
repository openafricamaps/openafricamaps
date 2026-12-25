'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { ScrollTrigger, useGSAP } from './motion';
import find from './ecrans/chercher.jpg';
import go from './ecrans/aller.jpg';
import deliver from './ecrans/livrer.jpg';
import reach from './ecrans/mesurer.jpg';
import offline from './ecrans/hors-ligne.jpg';
import findSmall from './ecrans/chercher-telephone.jpg';
import goSmall from './ecrans/aller-telephone.jpg';
import deliverSmall from './ecrans/livrer-telephone.jpg';
import reachSmall from './ecrans/mesurer-telephone.jpg';
import offlineSmall from './ecrans/hors-ligne-telephone.jpg';
import type { HomeTexts } from './texts';

const SCREENS = [
  { image: find, small: findSmall, href: '/carte#/explorer' },
  { image: go, small: goSmall, href: '/carte#/trajet' },
  { image: deliver, small: deliverSmall, href: '/carte#/tournee' },
  { image: reach, small: reachSmall, href: '/carte#/zones' },
  { image: offline, small: offlineSmall, href: '/carte#/hors-ligne' },
];

export function Screens({ t }: { t: HomeTexts['screens'] }) {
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
          {SCREENS.map(({ small, href }, i) => (
            <li key={href} className={i === shown ? 'is-shown' : ''}>
              <Image src={small} alt={t.list[i].alt} sizes="80vw" className="screen-inline" />
              <h3>{t.list[i].title}</h3>
              <p>{t.list[i].text}</p>
              <a href={href}>{t.try}</a>
            </li>
          ))}
        </ol>
        <div className="screen-frame" aria-hidden>
          {SCREENS.map(({ image, href }, i) => <Image key={href} src={image} alt="" sizes="60vw" className={i === shown ? 'is-shown' : ''} />)}
        </div>
      </div>
    </section>
  );
}
