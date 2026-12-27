import type { Vehicle } from '@contract';

/**
 * Personnes inventées pour la démonstration. Leurs numéros sont dans la tranche
 * +223 20 00, que nous n'avons vue attribuée à aucun opérateur.
 */
export interface DemoDriver {
  name: string;
  phone: string;
  licence: string;
  vehicle: Vehicle;
}

const phone = (n: number) => `+2232000${String(n).padStart(4, '0')}`;

export const ADMIN = { name: 'Aïssata Koné', phone: phone(1) };
export const CLIENT = { name: 'Oumou Diarra', phone: phone(2) };
export const DRIVER: DemoDriver = {
  name: 'Bakary Traoré',
  phone: phone(3),
  licence: 'ML-DEMO-0003',
  vehicle: { kind: 'moto', model: 'TVS Star HLX 125', color: 'Rouge', plate: 'DM 0003 MD' },
};

/** Conduits par `pnpm simulate`. */
export const SIMULATED: DemoDriver[] = (
  [
    ['Modibo Coulibaly', 'moto', 'Sanili 110', 'Noire'],
    ['Seydou Keïta', 'moto', 'Haojue KA 125', 'Bleue'],
    ['Drissa Sangaré', 'moto', 'TVS Star HLX 125', 'Rouge'],
    ['Adama Togola', 'moto', 'Bajaj Boxer 150', 'Noire'],
    ['Lassana Sissoko', 'moto', 'Sanili 125', 'Verte'],
    ['Mamadou Cissé', 'car', 'Toyota Corolla', 'Jaune'],
    ['Ibrahim Maïga', 'car', 'Mercedes 190', 'Jaune'],
    ['Souleymane Dembélé', 'car', 'Toyota Starlet', 'Jaune'],
  ] as const
).map(([name, kind, model, color], index) => ({
  name,
  phone: phone(101 + index),
  licence: `ML-DEMO-${101 + index}`,
  vehicle: {
    kind,
    model,
    color,
    plate: `${kind === 'moto' ? 'DM' : 'DV'} ${101 + index} MD`,
  },
}));

/** Dossiers à valider dans la console. */
export const PENDING: DemoDriver[] = [
  {
    name: 'Fatoumata Bagayoko',
    phone: phone(201),
    licence: 'ML-DEMO-0201',
    vehicle: { kind: 'moto', model: 'Haojue KA 110', color: 'Blanche', plate: 'DM 201 MD' },
  },
  {
    name: 'Cheick Ballo',
    phone: phone(202),
    licence: 'ML-DEMO-0202',
    vehicle: { kind: 'car', model: 'Toyota Yaris', color: 'Jaune', plate: 'DV 202 MD' },
  },
];

export const CLIENTS = [
  'Awa Samaké',
  'Boubacar Fofana',
  'Kadiatou Touré',
  'Moussa Doumbia',
  'Rokia Konaté',
  'Yacouba Sidibé',
].map((name, index) => ({ name, phone: phone(301 + index) }));

/** Lieux connus de Bamako, d'après OpenStreetMap. Cherchés dans OpenAfricaMaps au moment du seed. */
export const PLACES = [
  'Marché de Médine',
  'Hôpital Gabriel Touré',
  'Gare routière de Sogoniko',
  'Tour de l’Afrique',
  'Stade du 26 Mars',
  'Grand Marché',
  'ACI 2000',
  'Aéroport International President Modibo Keïta',
  'Badalabougou',
  'Hamdallaye',
  'Lafiabougou',
  'Magnambougou',
  'Djélibougou',
  'Kalaban Coura',
  'Hippodrome I',
  'Faladie',
];
