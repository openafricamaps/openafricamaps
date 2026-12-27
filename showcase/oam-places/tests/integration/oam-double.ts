import { fakeSource, makePlace } from '../fake-source';

export const OAM_PLACE = makePlace({
  id: 'n1',
  name: 'Pharmacie du Fleuve',
  position: { latitude: 12.63, longitude: -8 },
  distanceMeters: 0,
  osmUrl: 'https://www.openstreetmap.org/node/1',
});

/** OpenAfricaMaps est joué ici ; les parcours Playwright appellent le vrai. */
export const oam = { current: fakeSource('oam', [OAM_PLACE]) };
