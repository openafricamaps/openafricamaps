/**
 * Every number and answer shown on the home page, with where it comes from.
 * Trips: `scripts/bamako.py` and `scripts/puissance.mjs`, OpenStreetMap of November 2026.
 */
export const FACTS = {
  /** Countries of the catalogue of the service. */
  countries: 54,
  /** `places` and `localities` of the Mali import. */
  places: 23_036,
  localities: 18_188,
  /** `/v1/routes/directions`, from Bolibana to the client of the scene. */
  motorcycleKm: 6.2,
  carKm: 7.4,
  /** Map and search database of the Bamako pack: less than this, in megabytes. */
  offlinePack: 6,
};

/** `/v1/routes/navigation`, the same turn of the same trip, with `language=…` */
export const TURNS = [
  { code: 'en', label: 'English', text: 'In 400 meters, turn left just before Marché de Bougouba' },
  { code: 'fr', label: 'Français', text: 'Dans 400 mètres, tu tournes à gauche juste avant Marché de Bougouba' },
  { code: 'ar', label: 'العربية', text: 'بعد 400 متر، انعطف يساراً قبل Marché de Bougouba' },
  { code: 'pt', label: 'Português', text: 'Em 400 metros, vire à esquerda logo antes de Marché de Bougouba' },
  { code: 'sw', label: 'Kiswahili', text: 'Baada ya mita 400, pinda kushoto kabla ya Marché de Bougouba' },
];

/** What can be built with the service, as kept with a feedback, whatever the language of the page. */
export const JOBS = ['Livrer', 'Transporter', 'Soigner', 'Dépanner', 'Financer', 'Administrer', 'Cultiver', 'Accueillir'];
