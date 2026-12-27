import { OamClient } from '@openafricamaps/sdk';
import { config } from './config';

/** Carte et recherche, avec la clé publique. Le reste passe par notre serveur. */
export const oam = new OamClient({
  baseUrl: config.oamUrl,
  apiKey: config.oamKey,
  // Sans ceci, le SDK appelle `fetch` comme une méthode de son client, et un
  // navigateur refuse (« Illegal invocation »). Voir wiki/06.
  fetch: (input, init) => fetch(input, init),
});
