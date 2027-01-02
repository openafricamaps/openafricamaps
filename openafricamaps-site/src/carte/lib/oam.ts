import { OamApiError, OamClient, type OamMapTheme } from '@openafricamaps/sdk';
import { createStore } from './store';
import { LANG, tr } from './i18n';

export type DataLanguage = 'fr' | 'en' | 'pt' | 'ar' | 'sw';

export interface Settings {
  apiKey: string;
  /** Names on the map, addresses and voice; `auto` follows the application. */
  dataLang: 'auto' | DataLanguage;
  theme: 'auto' | 'light' | 'dark';
  /** `auto` follows the theme of the application. */
  mapStyle: 'auto' | OamMapTheme;
  /** ISO code, `*` for all of them, or empty for the default country of the service. */
  country: string;
  voice: boolean;
}

export const settings = createStore<Settings>(
  { apiKey: '', dataLang: 'auto', theme: 'auto', mapStyle: 'auto', country: '', voice: true },
  'oam.settings',
);

const spoken = ({ dataLang }: Settings): DataLanguage => (dataLang === 'auto' ? LANG : dataLang);
export const dataLang = () => spoken(settings.get());
export const useDataLang = () => spoken(settings.use());

export const SERVICE_URL = process.env.NEXT_PUBLIC_OAM_URL!;

let current: { key: string; client: OamClient } | null = null;

/** The client of the public API, with the key typed in the settings if any. */
export function oam(): OamClient {
  const key = settings.get().apiKey.trim();
  if (current?.key !== key) {
    current = {
      key,
      client: new OamClient({
        baseUrl: SERVICE_URL,
        apiKey: key || undefined,
        fetch: (input, init) => globalThis.fetch(input, init),
      }),
    };
  }
  return current.client;
}

/** The choice "every installed country" of the settings. */
export const EVERY_COUNTRY = '*';

export function countryFilter(): string | undefined {
  const { country } = settings.get();
  return country && country !== EVERY_COUNTRY ? country : undefined;
}

/** The same choice, for address searches: they stay in the default country unless told otherwise. */
export const addressScope = () => (settings.get().country === EVERY_COUNTRY ? { worldwide: true } : { country: countryFilter() });

const CODES: Record<string, string> = {
  NO_ROUTE_FOUND: tr('No road links these points.', 'Aucune route ne relie ces points.'),
  LOCATION_NOT_COVERED: tr('This place is not in the countries installed on the service.', 'Cet endroit n\'est pas dans les pays installés sur le service.'),
  ROUTING_ENGINE_UNAVAILABLE: tr('The routing engine is stopped. The search and the map still work.', 'Le moteur de trajets est arrêté. La recherche et la carte fonctionnent toujours.'),
  FEATURE_DISABLED: tr('This feature is turned off on this service.', 'Cette fonction est éteinte sur ce service.'),
  TILES_NOT_READY: tr('The base map has not been built on this service yet.', 'Le fond de carte n\'est pas encore fabriqué sur ce service.'),
};

/** What went wrong, in words the person can act on. */
export function errorText(error: unknown): string {
  if (error instanceof OamApiError) {
    if (error.code === 'FEATURE_DISABLED') return CODES.FEATURE_DISABLED;
    if (error.status === 429) return tr('Too many requests in a row. Wait a minute, then try again.', 'Trop de demandes à la suite. Attendez une minute, puis réessayez.');
    if (error.status === 401 || error.status === 403) {
      return tr('The service asks for a valid access key. Add it in the settings.', 'Le service demande une clé d\'accès valable. Ajoutez-la dans les réglages.');
    }
    if (error.field === 'avoid') {
      return tr('These cannot be avoided together. Remove one of them.', 'Impossible de tout éviter à la fois. Retirez un des choix.');
    }
    const known = CODES[error.code];
    if (known) return known;
    if (error.status === 503) return tr('The service is not available right now. Try again in a moment.', 'Le service n\'est pas disponible pour le moment. Réessayez dans un instant.');
    if (error.status === 404) return tr('Nothing found at this place.', 'Rien trouvé à cet endroit.');
    return error.message;
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return tr('The service takes too long to answer. Try again.', 'Le service met trop de temps à répondre. Réessayez.');
  }
  if (error instanceof TypeError) {
    return navigator.onLine
      ? tr(`The service does not answer at ${SERVICE_URL}. Check that it is started.`, `Le service ne répond pas à l'adresse ${SERVICE_URL}. Vérifiez qu'il est démarré.`)
      : tr('You are offline. Open a downloaded map in “Offline”.', 'Vous êtes hors connexion. Ouvrez une carte téléchargée dans « Hors ligne ».');
  }
  return error instanceof Error ? error.message : tr('Something went wrong.', 'Une erreur est survenue.');
}
