import type { StaticImageData } from 'next/image';
import type { Lang } from '@/langue';
import findEn from './en/chercher.jpg';
import findEnSmall from './en/chercher-telephone.jpg';
import goEn from './en/aller.jpg';
import goEnSmall from './en/aller-telephone.jpg';
import deliverEn from './en/livrer.jpg';
import deliverEnSmall from './en/livrer-telephone.jpg';
import reachEn from './en/mesurer.jpg';
import reachEnSmall from './en/mesurer-telephone.jpg';
import offlineEn from './en/hors-ligne.jpg';
import offlineEnSmall from './en/hors-ligne-telephone.jpg';
import findFr from './fr/chercher.jpg';
import findFrSmall from './fr/chercher-telephone.jpg';
import goFr from './fr/aller.jpg';
import goFrSmall from './fr/aller-telephone.jpg';
import deliverFr from './fr/livrer.jpg';
import deliverFrSmall from './fr/livrer-telephone.jpg';
import reachFr from './fr/mesurer.jpg';
import reachFrSmall from './fr/mesurer-telephone.jpg';
import offlineFr from './fr/hors-ligne.jpg';
import offlineFrSmall from './fr/hors-ligne-telephone.jpg';

interface Picture { image: StaticImageData; small: StaticImageData; screen: string }

/** Pictures of the map application, in each language (taken by `scripts/ecrans.mjs`). */
export const PICTURES: Record<Lang, Picture[]> = {
  en: [
    { image: findEn, small: findEnSmall, screen: 'explorer' },
    { image: goEn, small: goEnSmall, screen: 'trajet' },
    { image: deliverEn, small: deliverEnSmall, screen: 'tournee' },
    { image: reachEn, small: reachEnSmall, screen: 'zones' },
    { image: offlineEn, small: offlineEnSmall, screen: 'hors-ligne' },
  ],
  fr: [
    { image: findFr, small: findFrSmall, screen: 'explorer' },
    { image: goFr, small: goFrSmall, screen: 'trajet' },
    { image: deliverFr, small: deliverFrSmall, screen: 'tournee' },
    { image: reachFr, small: reachFrSmall, screen: 'zones' },
    { image: offlineFr, small: offlineFrSmall, screen: 'hors-ligne' },
  ],
};
