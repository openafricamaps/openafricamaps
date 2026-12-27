import type { Motif } from '@contract';

/** Les illustrations du projet, avec le nom qu'un commerçant leur donnerait. */
export const MOTIFS: Record<Motif, string> = {
  rice: 'Riz au gras', to: 'Tô', grill: 'Brochettes', fish: 'Poisson', attieke: 'Attiéké', stew: 'Sauce et riz',
  bread: 'Pain', cake: 'Gâteau', juice: 'Jus', milk: 'Lait', eggs: 'Œufs', tomato: 'Tomates', onion: 'Oignons',
  mango: 'Mangues', plantain: 'Bananes', greens: 'Légumes verts', sack: 'Sac de grain', oil: 'Bidon',
  soap: 'Savon', cement: 'Ciment', tools: 'Outils', parcel: 'Colis',
};
