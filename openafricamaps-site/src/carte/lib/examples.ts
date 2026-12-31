import { tr } from './i18n';

/** Ready-made contents for every screen that asks for a file or a list. */
export const EXAMPLE = {
  tour: tr(`name;latitude;longitude
Depot, Bolibana;12.6392;-8.0028
Client, Hamdallaye;12.6439;-8.0322
Client, Missira;12.6569;-7.9832
Client, Dar Salam;12.6498;-8.0053
Client, Grand Marché;12.6443;-7.9970`, `nom;latitude;longitude
Dépôt, Bolibana;12.6392;-8.0028
Client, Hamdallaye;12.6439;-8.0322
Client, Missira;12.6569;-7.9832
Client, Dar Salam;12.6498;-8.0053
Client, Grand Marché;12.6443;-7.9970`),
  addresses: `Hamdallaye, Bamako
Missira, Bamako
Badalabougou, Bamako
Grand Marché
Koulikoro
Ségou`,
  positions: `12.6392, -8.0028
12.6439, -8.0322
12.6569, -7.9832
12.6463, -8.0028`,
};
/** From Bolibana to Médina Coura, in Bamako. */
export const EXAMPLE_TRIP = [
  { name: 'Bolibana', point: { latitude: 12.6392, longitude: -8.0028 } },
  { name: 'Missira', point: { latitude: 12.6569, longitude: -7.9832 } },
];
