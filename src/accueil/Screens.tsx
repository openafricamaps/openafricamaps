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

const SCREENS = [
  { image: find, small: findSmall, href: '/carte#/explorer', title: 'Chercher', text: 'Un lieu, un quartier, un repère, même mal écrit. La fiche dit où c’est avec des mots simples.', alt: 'Fiche d’une pharmacie de Hamdallaye, avec son adresse écrite par repère' },
  { image: go, small: goSmall, href: '/carte#/trajet', title: 'Y aller', text: 'À moto ou en voiture, avec le guidage à la voix et un nouveau calcul si on se trompe de route.', alt: 'Trajet à moto dans Bamako, avec deux options' },
  { image: deliver, small: deliverSmall, href: '/carte#/tournee', title: 'Livrer', text: 'Donnez vos arrêts, ou un fichier. Le service trouve le meilleur ordre et la durée totale.', alt: 'Tournée de quatre arrêts dans Bamako, dans le meilleur ordre' },
  { image: reach, small: reachSmall, href: '/carte#/zones', title: 'Savoir jusqu’où', text: 'Voyez ce qu’on atteint en 5, 10 ou 15 minutes, et les lieux qui s’y trouvent.', alt: 'Zones atteintes en 5, 10 et 15 minutes à moto depuis le centre de Bamako' },
  { image: offline, small: offlineSmall, href: '/carte#/hors-ligne', title: 'Partir sans réseau', text: 'Téléchargez la ville une fois. La carte et la recherche marchent ensuite sans connexion.', alt: 'Recherche de pharmacies dans Bamako sans connexion' },
];

export function Screens() {
  const list = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState(0);
  useGSAP(() => {
    for (const [i, item] of [...list.current!.children].entries()) {
      ScrollTrigger.create({ trigger: item, start: 'top 55%', end: 'bottom 55%', onToggle: ({ isActive }) => isActive && setShown(i) });
    }
  });
  return (
    <section id="ecrans" className="section" data-tone="ivory">
      <div className="section-head"><h2>Voyez-la à l’œuvre, tout de suite.</h2></div>
      <div className="screens">
        <ol ref={list}>
          {SCREENS.map(({ small, href, title, text, alt }, i) => (
            <li key={title} className={i === shown ? 'is-shown' : ''}>
              <Image src={small} alt={alt} sizes="80vw" className="screen-inline" />
              <h3>{title}</h3>
              <p>{text}</p>
              <a href={href}>Essayer</a>
            </li>
          ))}
        </ol>
        <div className="screen-frame" aria-hidden>
          {SCREENS.map(({ image, title }, i) => <Image key={title} src={image} alt="" sizes="60vw" className={i === shown ? 'is-shown' : ''} />)}
        </div>
      </div>
    </section>
  );
}
