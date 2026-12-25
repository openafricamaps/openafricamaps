/**
 * Every number and answer shown on the home page, with where it comes from.
 * Streets, buildings and trips: `scripts/bamako.py`, OpenStreetMap of November 2026.
 */
export const FACTS = {
  /** Countries of the catalogue of the service. */
  countries: 54,
  /** `places` and `localities` of the Mali import. */
  places: '23 036',
  localities: '18 188',
  /** Share of the length of the streets without a name, on 4 222 km in and around Bamako. */
  unnamedStreets: '83 %',
  measuredStreets: '4 222 km',
  /** `/v1/directions`, from Bolibana to the client of the scene. */
  motorcycleKm: '6,2 km',
  carKm: '7,4 km',
  /** Map and search database of the Bamako pack. */
  offlinePack: 'moins de 6 Mo',
};

export const PLUS_CODE = '7C4JJ2XW+7M';

/** `/v1/geocode/reverse?at=12.64814,-7.95334&language=…` */
export const ADDRESSES = [
  { code: 'fr', label: 'Français', text: 'À 50 m au nord-est de Marché de Bougouba, Bougouba, Bamako' },
  { code: 'en', label: 'English', text: '50 m northeast of Marché de Bougouba, Bougouba, Bamako' },
  { code: 'ar', label: 'العربية', text: 'على بعد 50 م شمال شرق Marché de Bougouba, Bougouba, Bamako' },
  { code: 'pt', label: 'Português', text: 'A 50 m a nordeste de Marché de Bougouba, Bougouba, Bamako' },
  { code: 'sw', label: 'Kiswahili', text: 'Mita 50 kaskazini-mashariki mwa Marché de Bougouba, Bougouba, Bamako' },
];
