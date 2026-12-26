import type { Tone } from './labels';
import { errorText } from './oam';
import { server, ServerError } from './server';
import { tr } from './i18n';

export interface UsageDay { date: string; requests: number; units: number; errors: number }
export interface Usage { days: UsageDay[]; byDomain: Record<string, number>; totals: Omit<UsageDay, 'date'> }

export interface Overview {
  kpis: {
    requests30d: number; units30d: number; errors30d: number; activeKeys: number; totalKeys: number; countriesCatalog: number;
    countriesInstalled: number; countriesReady: number; placesTotal: number; customPlacesTotal: number; runningJobs: number;
  };
  usageSeries: UsageDay[];
  usageByDomain: Record<string, number>;
}

export interface ApiKey {
  id: string; name: string; prefix: string; kind: 'SECRET' | 'PUBLIC'; scopes: string[]; allowedOrigins: string[]; rpm: number;
  dailyQuota: number | null; expiresAt: string | null; revokedAt: string | null; lastUsedAt: string | null; createdAt: string;
  usage: { todayUnits: number; monthRequests: number; monthUnits: number; monthErrors: number };
}
export interface KeyInput {
  name: string; kind?: ApiKey['kind']; scopes: string[]; allowedOrigins: string[]; rpm: number; dailyQuota: number | null; expiresAt: string | null;
}

export interface Job {
  id: string; type: string; countryId: string | null; status: string; progress: number; currentStep: string | null;
  steps: Array<{ key: string; label: string; detail?: string; status: string; startedAt?: string; endedAt?: string }> | null;
  logs: Array<{ at: string; level: string; message: string }> | null;
  error?: string | null; createdAt: string; startedAt?: string | null; endedAt?: string | null;
}

export interface InstalledCountry {
  id: string; code: string; name: string; status: string; opsStatus: string; updateSchedule: string | null;
  lastImportedAt: string | null; osmDataTimestamp: string | null; osmCheckedAt: string | null;
  counts: { places: number; streets: number; adminAreas: number; localities: number; total: number };
  activeJob: { id: string; type: string; progress: number } | null;
}
export interface CountryDetail extends InstalledCountry { boundaries: { levels: Array<{ level: number; count: number }>; localities: number } }
export interface CatalogEntry { code: string; name: string; nameFr: string; region: string; installed: boolean; country: InstalledCountry | null }

export interface CustomPlace {
  externalId: string; name: string; countryCode: string; categorySlug: string | null; latitude: number; longitude: number;
  address: string | null; phone: string | null; website: string | null; openingHours: string | null; tags: Record<string, string> | null;
}
export type CustomPlaceInput = Pick<CustomPlace, 'externalId' | 'name' | 'latitude' | 'longitude'> &
  Partial<Record<'categorySlug' | 'address' | 'phone' | 'website' | 'openingHours', string>> & { tags?: Record<string, string> };

export type SettingName =
  | 'OAM_BASEMAP_PROVIDER' | 'OAM_TILES_AFTER_IMPORT' | 'OAM_UPDATE_SCHEDULE' | 'OAM_UPDATE_WINDOW' | 'OAM_PROFILES'
  | 'OAM_ROUTING_AFTER_IMPORT' | 'OAM_TRAFFIC_PROFILE' | 'OAM_ETA_FACTOR' | 'OAM_RATE_LIMIT_PER_MINUTE';
export interface ServiceSettings {
  /** `initial` applies again once the choice of the administration is removed. */
  settings: Record<SettingName, { value: string; source: 'admin' | 'env' | 'default'; initial: string }>;
  features: Record<string, boolean>;
  engines: Array<{ mode: string; profile: string; answers: boolean }>;
  timezone: string;
}

/** The service explains its refusals in English. */
export function settingsError(error: unknown): string {
  if (error instanceof ServerError) {
    if (error.status === 503) return tr('The database of the service is out of date: run “pnpm db:migrate” in the OpenAfricaMaps folder, then try again.', 'La base de données du service n\'est pas à jour : lancez « pnpm db:migrate » dans le dossier d\'OpenAfricaMaps, puis réessayez.');
    if (error.status === 400) return tr(`Value refused, nothing has changed. Answer of the service: ${error.message}`, `Valeur refusée, rien n'a changé. Réponse du service : ${error.message}`);
  }
  return errorText(error);
}

const call = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> =>
  (await server(`/v1/admin${path}`, { method, body })).json() as Promise<T>;
const id = encodeURIComponent;

export const admin = {
  overview: () => call<Overview>('/console/overview'),
  usage: (days: number, keyId?: string) => call<Usage>(`/console/usage?days=${days}${keyId ? `&keyId=${id(keyId)}` : ''}`),
  keys: async () => (await call<{ data: ApiKey[] }>('/console/keys')).data,
  createKey: (input: KeyInput) => call<{ key: string }>('/console/keys', 'POST', input),
  updateKey: (keyId: string, input: Omit<KeyInput, 'kind'>) => call(`/console/keys/${id(keyId)}`, 'PATCH', input),
  rotateKey: (keyId: string) => call<{ key: string }>(`/console/keys/${id(keyId)}/rotate`, 'POST'),
  revokeKey: (keyId: string) => call(`/console/keys/${id(keyId)}`, 'DELETE'),

  settings: async () => (await call<{ data: ServiceSettings }>('/console/settings')).data,
  /** `null` goes back to the value of `.env`. */
  changeSettings: async (change: { settings?: Partial<Record<SettingName, string | null>>; features?: Record<string, boolean> }) =>
    (await call<{ data: Pick<ServiceSettings, 'settings' | 'features'> }>('/console/settings', 'PATCH', change)).data,

  datasets: () => call<{ jobTypes: Record<string, { available: boolean; label: string }> }>('/geo/datasets'),
  catalog: () => call<CatalogEntry[]>('/geo/catalog'),
  countries: () => call<InstalledCountry[]>('/geo/countries'),
  country: (code: string) => call<CountryDetail>(`/geo/countries/${id(code)}`),
  addCountry: (code: string) => call<InstalledCountry>('/geo/countries', 'POST', { code }),
  enableCountry: (countryId: string, enabled: boolean) => call(`/geo/countries/${id(countryId)}/enabled`, 'PATCH', { enabled }),
  scheduleCountry: (countryId: string, schedule: string | null) => call(`/geo/countries/${id(countryId)}/schedule`, 'PATCH', { schedule }),
  importCountry: (countryId: string) => call<Job>(`/geo/countries/${id(countryId)}/import`, 'POST', {}),
  importBoundaries: (countryId: string) => call<Job>(`/geo/countries/${id(countryId)}/boundaries`, 'POST'),
  rebuildRouting: () => call<Job>('/geo/routing-rebuild', 'POST'),
  buildTiles: () => call<Job>('/geo/tiles-build', 'POST'),

  jobs: (filter: { type?: string; status?: string }) => {
    const query = new URLSearchParams({ limit: '50', ...(filter.type ? { type: filter.type } : {}), ...(filter.status ? { status: filter.status } : {}) });
    return call<Job[]>(`/geo/jobs?${query}`);
  },
  activeJobs: () => call<Job[]>('/geo/jobs/active'),
  job: (jobId: string) => call<Job>(`/geo/jobs/${id(jobId)}`),
  cancelJob: (jobId: string) => call(`/geo/jobs/${id(jobId)}/cancel`, 'POST'),

  places: async (filter: { q?: string; category?: string }) => {
    const query = new URLSearchParams({ limit: '500', ...(filter.q ? { q: filter.q } : {}), ...(filter.category ? { category: filter.category } : {}) });
    return (await call<{ data: CustomPlace[] }>(`/geo/places?${query}`)).data;
  },
  savePlaces: (country: string, items: CustomPlaceInput[]) =>
    call<{ inserted: number; updated: number; outside: number }>('/geo/places', 'POST', { country, items }),
  deletePlace: (externalId: string) => call(`/geo/places/${id(externalId)}`, 'DELETE'),

  trafficSpeeds: (segments: Array<{ fromOsmNodeId: number; toOsmNodeId: number; speedKmh: number }>, refresh: boolean) =>
    call<{ updatedSegments: number; jobId?: string }>('/geo/routing/traffic-speeds', 'POST', { segments, refresh }),
};

/** The service writes its steps in English. */
export const STEP_NAME: Record<string, string> = {
  boundaries: tr('Administrative boundaries', 'Limites administratives'), download: tr('Download of the OpenStreetMap data', 'Téléchargement des données OpenStreetMap'), staging: tr('Preparation of the data', 'Préparation des données'),
  localities: tr('Cities, villages and neighborhoods', 'Villes, villages et quartiers'), streets: tr('Streets', 'Rues'), places: tr('Places', 'Lieux'), stats: tr('Counting', 'Comptage'), merge: tr('Merging the countries', 'Réunion des pays'),
  extract: tr('Reading the roads', 'Lecture des routes'), partition: tr('Splitting the network', 'Découpage du réseau'), customize: tr('Computing the travel times', 'Calcul des durées'), switch: tr('Going live', 'Mise en service'),
  source: tr('Source of the map', 'Source de la carte'), generate: tr('Building the map', 'Fabrication de la carte'), prepare: tr('Copy of the live network', 'Copie du réseau en service'),
};
export const STEP_TONE: Record<string, Tone> = { done: 'good', running: 'active', failed: 'bad', skipped: 'neutral', pending: 'neutral' };
export const STEP_LABEL: Record<string, string> = { done: tr('Done', 'Fait'), running: tr('Running', 'En cours'), failed: tr('Failed', 'Échec'), skipped: tr('Skipped', 'Passé'), pending: tr('To come', 'À venir') };
