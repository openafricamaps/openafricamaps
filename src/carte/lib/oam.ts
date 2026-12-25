import { OamApiError, OamClient, type OamMapTheme } from '@openafricamaps/sdk';
import { createStore } from './store';

export type DataLanguage = 'fr' | 'en' | 'pt' | 'ar' | 'sw';

export interface Settings {
  apiKey: string;
  lang: DataLanguage;
  theme: 'auto' | 'light' | 'dark';
  /** `auto` follows the theme of the application. */
  mapStyle: 'auto' | OamMapTheme;
  /** ISO code, `*` for all of them, or empty for the default country of the service. */
  country: string;
  voice: boolean;
}

export const settings = createStore<Settings>(
  { apiKey: '', lang: 'fr', theme: 'auto', mapStyle: 'auto', country: '', voice: true },
  'oam.settings',
);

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
  NO_ROUTE_FOUND: 'Aucune route ne relie ces points.',
  LOCATION_NOT_COVERED: "Cet endroit n'est pas dans les pays installés sur le service.",
  ROUTING_ENGINE_UNAVAILABLE: 'Le moteur de trajets est arrêté. La recherche et la carte fonctionnent toujours.',
  FEATURE_DISABLED: 'Cette fonction est éteinte sur ce service.',
  TILES_NOT_READY: "Le fond de carte n'est pas encore fabriqué sur ce service.",
};

/** What went wrong, in words the person can act on. */
export function errorText(error: unknown): string {
  if (error instanceof OamApiError) {
    if (error.code === 'FEATURE_DISABLED') return CODES.FEATURE_DISABLED;
    if (error.status === 429) return 'Trop de demandes à la suite. Attendez une minute, puis réessayez.';
    if (error.status === 401 || error.status === 403) {
      return "Le service demande une clé d'accès valable. Ajoutez-la dans les réglages.";
    }
    const known = CODES[error.code];
    if (known) return known;
    if (error.status === 503) return "Le service n'est pas disponible pour le moment. Réessayez dans un instant.";
    if (error.status === 404) return 'Rien trouvé à cet endroit.';
    return error.message;
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'Le service met trop de temps à répondre. Réessayez.';
  }
  if (error instanceof TypeError) {
    return navigator.onLine
      ? `Le service ne répond pas à l'adresse ${SERVICE_URL}. Vérifiez qu'il est démarré.`
      : 'Vous êtes hors connexion. Ouvrez une carte téléchargée dans « Hors ligne ».';
  }
  return error instanceof Error ? error.message : 'Une erreur est survenue.';
}
