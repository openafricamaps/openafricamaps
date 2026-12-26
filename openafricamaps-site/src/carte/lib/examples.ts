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
  places: tr(`name;latitude;longitude;category;address;phone;hours;id;group;color;icon
Example: Bolibana shop;12.6401;-8.0031;boutique-kiosque;Avenue Mamadou Konaté;+223 70 00 00 01;Mo-Sa 08:00-20:00;example-1;Shops;Terracotta;Shop
Example: Hamdallaye pickup point;12.6439;-8.0322;boutique-kiosque;Avenue Cheik Zayed;+223 70 00 00 02;Mo-Su 09:00-21:00;example-2;Pickup points;Blue;Parcel
Example: Missira garage;12.6569;-7.9832;garage-reparation;Missira;+223 70 00 00 03;Mo-Fr 08:00-18:00;example-3;Workshops;Green;Workshop`, `nom;latitude;longitude;categorie;adresse;telephone;horaires;id;groupe;couleur;icone
Exemple : boutique Bolibana;12.6401;-8.0031;boutique-kiosque;Avenue Mamadou Konaté;+223 70 00 00 01;Mo-Sa 08:00-20:00;exemple-1;Boutiques;Terre;Boutique
Exemple : point relais Hamdallaye;12.6439;-8.0322;boutique-kiosque;Avenue Cheik Zayed;+223 70 00 00 02;Mo-Su 09:00-21:00;exemple-2;Points relais;Bleu;Colis
Exemple : garage Missira;12.6569;-7.9832;garage-reparation;Missira;+223 70 00 00 03;Mo-Fr 08:00-18:00;exemple-3;Ateliers;Vert;Atelier`),
  /** Real points of the road in Bamako, near Avenue Mamadou Konaté; the speeds are invented. */
  speeds: `depart,arrivee,kmh
5491723078,5491723077,18
5491723077,1622805559,22
1622805559,1622805046,25
1622805046,1622805365,20`,
};
/** From Bolibana to Médina Coura, in Bamako. */
export const EXAMPLE_TRIP = [
  { name: 'Bolibana', point: { latitude: 12.6392, longitude: -8.0028 } },
  { name: 'Missira', point: { latitude: 12.6569, longitude: -7.9832 } },
];
