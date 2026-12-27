import type { Hours, Motif, Point, ShopKind, VehicleKind } from '@contract';

/**
 * Personnes, commerces et prix inventés. Les quartiers sont ceux de Bamako, les
 * points sont pris au hasard dans leurs rues : aucun vrai commerce n'est décrit.
 */

type DemoProduct = [name: string, price: number, section: string, grams: number, motif: Motif, about?: string];
export interface DemoShop {
  name: string;
  kind: ShopKind;
  motif: Motif;
  owner: string;
  about: string;
  at: [number, number];
  hours: Hours;
  prep: number;
  zone: number;
  /** Part des commandes de la démonstration. */
  weight: number;
  products: DemoProduct[];
}

const everyDay = (from: string, to: string): Hours => Array.from({ length: 7 }, () => [{ from, to }]);
const closedSunday = (from: string, to: string): Hours => [...everyDay(from, to).slice(0, 6), []];
/** Toujours ouvert : la démonstration marche à toute heure. */
const always = everyDay('00:00', '00:00');

export const SHOPS: DemoShop[] = [
  {
    name: 'La Cuvette d’Oumou',
    kind: 'restaurant',
    motif: 'rice',
    owner: 'Oumou Diarra',
    about: 'Riz au gras, tô et sauces du jour, cuits au feu de bois.',
    at: [12.6596, -7.9851],
    hours: always,
    prep: 20,
    zone: 12,
    weight: 10,
    products: [
      ['Riz au gras', 1500, 'Plats', 650, 'rice', 'Au bœuf, avec chou, carotte et piment à part.'],
      ['Tô sauce gombo', 1000, 'Plats', 700, 'to', 'Tô de mil, sauce gombo à la viande.'],
      ['Sauce arachide et riz', 1500, 'Plats', 700, 'stew', 'Tigadèguèna, riz blanc.'],
      ['Fakoye', 2000, 'Plats', 700, 'stew', 'Feuilles de corète, viande de mouton, riz.'],
      ['Bissap', 300, 'Boissons', 500, 'juice', 'Fleurs d’hibiscus, menthe, peu de sucre.'],
      ['Gingembre', 300, 'Boissons', 500, 'juice', 'Pressé le matin.'],
      ['Dégué', 500, 'Douceurs', 350, 'milk', 'Mil et lait caillé.'],
    ],
  },
  {
    name: 'Grillades du Fleuve',
    kind: 'restaurant',
    motif: 'fish',
    owner: 'Seydou Konta',
    about: 'Capitaine et poulet braisés, face au fleuve.',
    at: [12.6231, -7.9966],
    hours: always,
    prep: 30,
    zone: 15,
    weight: 8,
    products: [
      ['Capitaine braisé', 4500, 'Braise', 900, 'fish', 'Entier, avec oignons et citron.'],
      ['Demi-poulet braisé', 3000, 'Braise', 700, 'grill'],
      ['Brochettes de bœuf (6)', 1800, 'Braise', 350, 'grill'],
      ['Alloco', 1000, 'À côté', 400, 'plantain', 'Banane plantain frite.'],
      ['Attiéké', 700, 'À côté', 350, 'attieke'],
      ['Tamarin', 300, 'Boissons', 500, 'juice'],
    ],
  },
  {
    name: 'Attiéké Sogolon',
    kind: 'restaurant',
    motif: 'attieke',
    owner: 'Sogolon Bah',
    about: 'Attiéké frais, poisson frit et alloco jusqu’à tard.',
    at: [12.6668, -7.9705],
    hours: everyDay('11:00', '01:00'),
    prep: 15,
    zone: 10,
    weight: 6,
    products: [
      ['Attiéké poisson', 1500, 'Plats', 650, 'attieke'],
      ['Attiéké poulet', 2000, 'Plats', 700, 'attieke'],
      ['Alloco et œuf', 1000, 'Plats', 450, 'plantain'],
      ['Jus de mangue', 500, 'Boissons', 500, 'mango'],
    ],
  },
  {
    name: 'Boulangerie Fama',
    kind: 'bakery',
    motif: 'bread',
    owner: 'Lassine Coulibaly',
    about: 'Pain à toute heure, gâteaux sur commande.',
    at: [12.6409, -8.0197],
    hours: everyDay('05:30', '21:00'),
    prep: 5,
    zone: 10,
    weight: 6,
    products: [
      ['Baguette', 250, 'Pains', 200, 'bread'],
      ['Pain de mil', 400, 'Pains', 400, 'bread'],
      ['Beignets (10)', 500, 'Douceurs', 300, 'cake'],
      ['Gâteau au yaourt', 3500, 'Douceurs', 800, 'cake', 'Pour huit personnes.'],
    ],
  },
  {
    name: 'Épicerie Djigui',
    kind: 'grocery',
    motif: 'sack',
    owner: 'Issa Sangaré',
    about: 'Riz, huile, lait et savon, livrés au portail.',
    at: [12.6151, -7.9857],
    hours: always,
    prep: 10,
    zone: 12,
    weight: 7,
    products: [
      ['Riz local, sac de 5 kg', 2750, 'Céréales', 5000, 'sack'],
      ['Riz local, sac de 25 kg', 13000, 'Céréales', 25000, 'sack'],
      ['Huile, bidon de 5 L', 6500, 'Cuisine', 4800, 'oil'],
      ['Lait en poudre, 400 g', 2200, 'Frais et lait', 450, 'milk'],
      ['Plateau de 30 œufs', 3000, 'Frais et lait', 1900, 'eggs'],
      ['Savon de Marseille (3)', 900, 'Maison', 900, 'soap'],
    ],
  },
  {
    name: 'Alimentation Benkadi',
    kind: 'grocery',
    motif: 'milk',
    owner: 'Kadidia Touré',
    about: 'La petite boutique du coin, ouverte la nuit.',
    at: [12.6707, -7.9467],
    hours: everyDay('07:00', '02:00'),
    prep: 8,
    zone: 8,
    weight: 4,
    products: [
      ['Lait caillé, 1 L', 1000, 'Frais et lait', 1050, 'milk'],
      ['Sucre, 1 kg', 650, 'Cuisine', 1000, 'sack'],
      ['Eau, pack de 6', 1800, 'Boissons', 9200, 'juice'],
      ['Savon noir, 500 g', 750, 'Maison', 500, 'soap'],
    ],
  },
  {
    name: 'L’Étal de Tanti Assa',
    kind: 'market',
    motif: 'tomato',
    owner: 'Assa Keïta',
    about: 'Légumes et fruits du matin, au tas ou au kilo.',
    at: [12.6531, -7.9903],
    hours: always,
    prep: 10,
    zone: 12,
    weight: 7,
    products: [
      ['Tomates, le tas', 500, 'Légumes', 1000, 'tomato'],
      ['Oignons, 2 kg', 1200, 'Légumes', 2000, 'onion'],
      ['Feuilles de patate', 200, 'Légumes', 300, 'greens'],
      ['Gombo, le tas', 300, 'Légumes', 400, 'greens'],
      ['Bananes plantain, 6', 1000, 'Fruits', 1500, 'plantain'],
      ['Mangues, 5', 1000, 'Fruits', 2000, 'mango'],
    ],
  },
  {
    name: 'Marché frais Sabali',
    kind: 'market',
    motif: 'greens',
    owner: 'Ramata Cissé',
    about: 'Poisson du fleuve et légumes verts.',
    at: [12.5986, -7.9621],
    hours: closedSunday('06:00', '18:30'),
    prep: 12,
    zone: 10,
    weight: 4,
    products: [
      ['Capitaine frais, 1 kg', 3500, 'Poisson', 1000, 'fish'],
      ['Salade, 3 pieds', 500, 'Légumes', 600, 'greens'],
      ['Tomates, 2 kg', 1200, 'Légumes', 2000, 'tomato'],
      ['Mangues, 5', 900, 'Fruits', 2000, 'mango'],
    ],
  },
  {
    name: 'Quincaillerie Baara',
    kind: 'hardware',
    motif: 'cement',
    owner: 'Drissa Koné',
    about: 'Ciment, outils et peinture, portés jusqu’au chantier.',
    at: [12.5894, -7.9499],
    hours: always,
    prep: 15,
    zone: 20,
    weight: 3,
    products: [
      ['Ciment, sac de 50 kg', 5500, 'Matériaux', 50000, 'cement'],
      ['Peinture blanche, 20 kg', 16000, 'Matériaux', 20000, 'oil'],
      ['Pelle ronde', 3500, 'Outils', 1800, 'tools'],
      ['Marteau', 2500, 'Outils', 800, 'tools'],
    ],
  },
  {
    name: 'Chez Dolo, le Garba',
    kind: 'restaurant',
    motif: 'attieke',
    owner: 'Amadou Dolo',
    about: 'Thon frit, attiéké et piment, servis vite.',
    at: [12.6343, -8.0291],
    hours: everyDay('10:00', '23:30'),
    prep: 10,
    zone: 10,
    weight: 5,
    products: [
      ['Garba', 1000, 'Plats', 550, 'attieke'],
      ['Garba double thon', 1500, 'Plats', 700, 'attieke'],
      ['Citronnade', 300, 'Boissons', 500, 'juice'],
    ],
  },
];

export const WAITING_SHOP: DemoShop = {
  name: 'Pâtisserie Niéléni',
  kind: 'bakery',
  motif: 'cake',
  owner: 'Niéléni Dembélé',
  about: 'Gâteaux d’anniversaire et biscuits.',
  at: [12.6478, -7.9771],
  hours: closedSunday('08:00', '20:00'),
  prep: 30,
  zone: 12,
  weight: 0,
  products: [['Gâteau au chocolat', 6000, 'Gâteaux', 1200, 'cake']],
};

export const CLIENTS = [
  'Awa Traoré',
  'Moussa Coulibaly',
  'Fatoumata Keïta',
  'Ibrahim Maïga',
  'Mariam Sidibé',
  'Boubacar Diallo',
  'Aminata Sissoko',
  'Cheick Doumbia',
  'Rokia Samaké',
  'Adama Fofana',
];

export interface DemoCourier {
  name: string;
  vehicle: VehicleKind;
  model: string;
  plate: string;
  at: [number, number];
  simulated?: boolean;
  waiting?: boolean;
}
export const COURIERS: DemoCourier[] = [
  { name: 'Bakary Traoré', vehicle: 'moto', model: 'Boxer rouge', plate: 'DÉMO 001', at: [12.6571, -7.9889] },
  { name: 'Salif Koïta', vehicle: 'moto', model: 'KTM noire', plate: 'DÉMO 002', at: [12.662, -7.983], simulated: true },
  { name: 'Yacouba Diop', vehicle: 'moto', model: 'Apsonic bleue', plate: 'DÉMO 003', at: [12.6205, -7.9921], simulated: true },
  { name: 'Hawa Camara', vehicle: 'moto', model: 'Scooter vert', plate: 'DÉMO 004', at: [12.6398, -8.0155], simulated: true },
  { name: 'Modibo Sanogo', vehicle: 'tricycle', model: 'Motor King', plate: 'DÉMO 005', at: [12.5925, -7.9535], simulated: true },
  { name: 'Alou Bagayoko', vehicle: 'car', model: 'Peugeot Partner', plate: 'DÉMO 006', at: [12.6452, -7.9922] },
  { name: 'Nouhoum Berthé', vehicle: 'truck', model: 'Kia 2,5 t', plate: 'DÉMO 007', at: [12.6012, -7.9582] },
  { name: 'Sékou Dao', vehicle: 'moto', model: 'Boxer noire', plate: 'DÉMO 008', at: [12.6655, -7.9722], waiting: true },
];

/** Où habitent les clients. */
export const DOORS: [number, number][] = [
  [12.6452, -7.9922],
  [12.6655, -7.9722],
  [12.6702, -7.9612],
  [12.6169, -7.9908],
  [12.6392, -8.0028],
  [12.6338, -8.0247],
  [12.6484, -8.0431],
  [12.6087, -7.9988],
  [12.6023, -7.9862],
  [12.6161, -7.9482],
  [12.5884, -7.9478],
  [12.5958, -7.9358],
  [12.5767, -7.9811],
  [12.6512, -7.9792],
];

export const PARCELS = ['Un pagne à coudre', 'Documents', 'Téléphone réparé', 'Chaussures', 'Médicaments', 'Clés'];
export const GOODS = ['Six chaises en plastique', 'Un réfrigérateur', 'Vingt sacs de charbon', 'Une moto en panne'];

export const point = ([latitude, longitude]: [number, number]): Point => ({ latitude, longitude });
