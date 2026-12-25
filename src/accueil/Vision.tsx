'use client';

import { useRef } from 'react';
import { gsap, MOVES, SplitText, useGSAP } from './motion';
import { Reveal } from './Reveal';

const PRINCIPLES = [
  { title: 'Chez vous', text: 'La carte, la recherche et les trajets tournent sur votre serveur. Si un fournisseur change ses prix ou s’arrête, vous continuez.' },
  { title: 'Ensemble', text: 'Les données viennent d’OpenStreetMap, la carte que tout le monde peut corriger. Une rue ajoutée par un habitant profite à tous.' },
  { title: 'Sans mentir', text: 'Quand une information manque, le service le dit. Il n’invente ni un horaire, ni un nom de rue, ni un embouteillage.' },
];

export function Vision() {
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
      <h2 ref={statement}>Une carte de l’Afrique doit parler comme ses habitants, marcher quand le réseau tombe, et appartenir à ceux qui s’en servent.</h2>
      <Reveal className="principles">
        {PRINCIPLES.map(({ title, text }) => (
          <div key={title} data-in>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </Reveal>
    </section>
  );
}
