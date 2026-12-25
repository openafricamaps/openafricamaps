/**
 * Every number and answer shown on the home page, with where it comes from.
 * Trips: `scripts/bamako.py` and `scripts/puissance.mjs`, OpenStreetMap of November 2026.
 */
export const FACTS = {
  /** Countries of the catalogue of the service. */
  countries: 54,
  /** `places` and `localities` of the Mali import. */
  places: '23 036',
  localities: '18 188',
  /** `/v1/routes/directions`, from Bolibana to the client of the scene. */
  motorcycleKm: '6,2 km',
  carKm: '7,4 km',
  /** Map and search database of the Bamako pack. */
  offlinePack: 'moins de 6 Mo',
};

/** `/v1/routes/navigation`, the same turn of the same trip, with `language=…` */
export const TURNS = [
  { code: 'fr', label: 'Français', text: 'Dans 400 mètres, tu tournes à gauche juste avant Marché de Bougouba' },
  { code: 'en', label: 'English', text: 'In 400 meters, turn left just before Marché de Bougouba' },
  { code: 'ar', label: 'العربية', text: 'بعد 400 متر، انعطف يساراً قبل Marché de Bougouba' },
  { code: 'pt', label: 'Português', text: 'Em 400 metros, vire à esquerda logo antes de Marché de Bougouba' },
  { code: 'sw', label: 'Kiswahili', text: 'Baada ya mita 400, pinda kushoto kabla ya Marché de Bougouba' },
];

/** What can be built with the service: possible uses, not customers. */
export const JOBS = [
  { title: 'Livrer', sector: 'Livraison', text: 'Trouver le client du premier coup, ranger les arrêts, annoncer l’heure d’arrivée.' },
  { title: 'Transporter', sector: 'Transport et moto-taxi', text: 'Envoyer la moto ou la voiture la plus proche, et montrer le trajet avant de partir.' },
  { title: 'Soigner', sector: 'Santé et secours', text: 'Choisir l’ambulance qui arrive en premier, et le centre de santé le plus vite atteint.' },
  { title: 'Dépanner', sector: 'Télécoms, eau et énergie', text: 'Organiser la journée des techniciens et retrouver chaque installation.' },
  { title: 'Financer', sector: 'Banque et paiement', text: 'Placer une agence ou un point de service là où les clients peuvent vraiment aller.' },
  { title: 'Administrer', sector: 'Mairies et services publics', text: 'Voir quels quartiers sont loin d’une école ou d’un centre de santé.' },
  { title: 'Cultiver', sector: 'Agriculture', text: 'Situer les villages et préparer la collecte des récoltes.' },
  { title: 'Accueillir', sector: 'Tourisme', text: 'Donner aux visiteurs une carte de la ville qui marche sans connexion.' },
];
