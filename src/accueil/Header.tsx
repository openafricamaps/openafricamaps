'use client';

import { useRef } from 'react';
import { Logo } from './Logo';
import { ScrollTrigger, useGSAP } from './motion';

const LINKS = [
  { href: '#problemes', label: 'Les problèmes' },
  { href: '#vision', label: 'La vision' },
  { href: '#ecrans', label: 'La carte' },
  { href: '#installer', label: 'Installer' },
  { href: '#etat', label: 'Où on en est' },
];

export function Header() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    // The bar takes the colours of what is under it.
    for (const section of document.querySelectorAll<HTMLElement>('[data-tone]')) {
      ScrollTrigger.create({
        trigger: section, start: 'top 40px', end: 'bottom 40px',
        onToggle: ({ isActive }) => { if (isActive) root.current!.dataset.over = section.dataset.tone; },
      });
    }
    ScrollTrigger.create({ start: 'top top', end: 'max', onUpdate: ({ direction, scroll }) => {
      root.current?.classList.toggle('is-away', direction === 1 && scroll() > window.innerHeight);
      root.current?.classList.toggle('is-top', scroll() < 40);
    } });
  });
  return (
    <header ref={root} className="bar is-top" data-over="night">
      <a className="skip" href="#problemes">Passer l’animation</a>
      <a href="#contenu" className="brand" aria-label="OpenAfricaMaps, haut de la page">
        <Logo size={30} />
        <span>OpenAfricaMaps</span>
      </a>
      <nav aria-label="Dans la page">
        {LINKS.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
      </nav>
      <a href="/carte" className="button button-small">Ouvrir la carte</a>
    </header>
  );
}
