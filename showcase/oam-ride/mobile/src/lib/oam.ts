import { OamClient } from '@openafricamaps/sdk';
import { config } from './config';

/** Carte et recherche, avec la clé publique. Le reste passe par notre serveur. */
export const oam = new OamClient({
  baseUrl: config.oamUrl,
  apiKey: config.oamKey,
});
