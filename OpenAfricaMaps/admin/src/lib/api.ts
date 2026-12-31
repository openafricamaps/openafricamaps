import type { StyleSpecification } from 'maplibre-gl';
import { http } from './http';
import { LANG } from './i18n';

export interface UsageDay {
  date: string;
  requests: number;
  units: number;
  errors: number;
}
export interface Usage {
  days: UsageDay[];
  byDomain: Record<string, number>;
  totals: Omit<UsageDay, 'date'>;
}
export interface Overview {
  kpis: {
    requests30d: number;
    errors30d: number;
    activeKeys: number;
    totalKeys: number;
    countriesCatalog: number;
    countriesInstalled: number;
    countriesReady: number;
    placesTotal: number;
    customPlacesTotal: number;
    runningJobs: number;
  };
  recentJobs: Array<Pick<Job, 'id' | 'type' | 'status' | 'progress' | 'createdAt'> & { countryCode: string | null }>;
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  kind: 'SECRET' | 'PUBLIC';
  scopes: string[];
  allowedOrigins: string[];
  rpm: number;
  dailyQuota: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  usage: { todayUnits: number; monthRequests: number; monthUnits: number; monthErrors: number };
}
export interface KeyInput {
  name: string;
  kind?: ApiKey['kind'];
  scopes: string[];
  allowedOrigins: string[];
  /** Left out: the limit of the service at the time of the creation. */
  rpm?: number;
  dailyQuota: number | null;
  expiresAt: string | null;
}

export interface JobStep {
  key: string;
  label: string;
  detail?: string;
  status: string;
  startedAt?: string;
  endedAt?: string;
}
export interface Job {
  id: string;
  type: string;
  countryId: string | null;
  status: string;
  progress: number;
  currentStep: string | null;
  steps: JobStep[] | null;
  logs: Array<{ at: string; level: string; message: string }> | null;
  params?: { boundariesOnly?: boolean } | null;
  error?: string | null;
  createdAt: string;
  startedAt?: string | null;
  endedAt?: string | null;
}

export interface InstalledCountry {
  id: string;
  code: string;
  name: string;
  status: string;
  opsStatus: string;
  updateSchedule: string | null;
  lastImportedAt: string | null;
  osmDataTimestamp: string | null;
  osmCheckedAt: string | null;
  counts: { places: number; streets: number; adminAreas: number; localities: number; total: number };
  activeJob: { id: string; type: string; progress: number } | null;
}
export interface CountryDetail extends InstalledCountry {
  boundaries: { levels: Array<{ level: number; count: number }>; localities: number };
}
export interface CatalogEntry {
  code: string;
  name: string;
  nameFr: string;
  region: string;
  installed: boolean;
  country: InstalledCountry | null;
}

export type DataLayer = 'places' | 'localities' | 'areas';
export type MissingField = 'category' | 'address' | 'phone' | 'openingHours';
/** Empty: no filter. */
export type DataFilter = {
  country?: string;
  q?: string;
  category?: string;
  source?: string;
  missing?: MissingField | '';
  kind?: string;
  level?: string;
};
export type Bounds = [west: number, south: number, east: number, north: number];
export interface DataSummary {
  places: {
    count: number;
    categories: Array<{ slug: string | null; name: string | null; count: number }>;
    sources: Array<{ source: string; count: number }>;
    missing: Record<MissingField, number>;
    bounds: Bounds | null;
  };
  localities: { count: number; kinds: Array<{ kind: string; count: number }>; bounds: Bounds | null };
  areas: { count: number; levels: Array<{ level: number; name: string | null; count: number }>; bounds: Bounds | null };
  streets: number;
}

export interface CustomPlace {
  externalId: string;
  name: string;
  countryCode: string;
  categorySlug: string | null;
  latitude: number;
  longitude: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  tags: Record<string, string> | null;
}
export type CustomPlaceInput = Pick<CustomPlace, 'externalId' | 'name' | 'latitude' | 'longitude'> &
  Partial<Record<'categorySlug' | 'address' | 'phone' | 'website' | 'openingHours', string>> & {
    tags?: Record<string, string>;
  };
export interface Category {
  slug: string;
  name: string;
}
/** What the service accepts in one request. */
export const PLACES_PER_REQUEST = 500;

export type SettingRule =
  | { type: 'number'; min: number; max: number; decimals: boolean }
  | { type: 'choice'; choices: string[] }
  | { type: 'text' };
export interface SettingView {
  value: string;
  source: 'admin' | 'env' | 'default';
  /** Applies again once the choice made here is removed. */
  initial: string;
  rule: SettingRule;
}
export interface ServiceSettings {
  settings: Record<string, SettingView>;
  features: Record<string, boolean>;
  engines: Array<{ mode: string; profile: string; answers: boolean }>;
  basemap: { version: string; provider: string; builtAt: string | null } | null;
  /** Another map is waiting to be built, or being built. */
  basemapBuilding: boolean;
  timezone: string;
}
export interface SettingsChange {
  /** `null` goes back to the value of `.env`. */
  settings?: Record<string, string | null>;
  features?: Record<string, boolean>;
}

export interface Health {
  status: string;
  timestamp: string;
  countries: string[];
  services: Record<string, string>;
}
export interface Capabilities {
  features: Record<string, boolean>;
  modes: string[];
  limits: Record<string, number>;
}

const id = encodeURIComponent;
const query = (values: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
const console = <T>(path: string, method?: string, body?: unknown) => http<T>(`/v1/admin/console${path}`, method, body);
const geo = <T>(path: string, method?: string, body?: unknown) => http<T>(`/v1/admin/geo${path}`, method, body);
const data = async <T>(answer: Promise<{ data: T }>) => (await answer).data;

export const api = {
  overview: () => console<Overview>('/overview'),
  usage: (days: number, keyId?: string) => console<Usage>(`/usage?${query({ days: String(days), keyId })}`),
  metrics: () => data(console<{ data: string }>('/metrics')),
  health: () => http<Health>('/health'),
  capabilities: () => data(http<{ data: Capabilities }>('/v1/capabilities')),

  keys: () => data(console<{ data: ApiKey[] }>('/keys')),
  createKey: (input: KeyInput) => console<{ key: string }>('/keys', 'POST', input),
  updateKey: (keyId: string, input: Omit<KeyInput, 'kind'>) => console(`/keys/${id(keyId)}`, 'PATCH', input),
  rotateKey: (keyId: string) => console<{ key: string }>(`/keys/${id(keyId)}/rotate`, 'POST'),
  revokeKey: (keyId: string) => console(`/keys/${id(keyId)}`, 'DELETE'),

  settings: () => data(console<{ data: ServiceSettings }>('/settings')),
  changeSettings: (change: SettingsChange) =>
    data(console<{ data: Pick<ServiceSettings, 'settings' | 'features'> }>('/settings', 'PATCH', change)),

  catalog: () => geo<CatalogEntry[]>('/catalog'),
  countries: () => geo<InstalledCountry[]>('/countries'),
  country: (code: string) => geo<CountryDetail>(`/countries/${id(code)}`),
  addCountry: (code: string) => geo<InstalledCountry>('/countries', 'POST', { code }),
  enableCountry: (countryId: string, enabled: boolean) =>
    geo(`/countries/${id(countryId)}/enabled`, 'PATCH', { enabled }),
  scheduleCountry: (countryId: string, schedule: string | null) =>
    geo(`/countries/${id(countryId)}/schedule`, 'PATCH', { schedule }),
  importCountry: (countryId: string) => geo<Job>(`/countries/${id(countryId)}/import`, 'POST', {}),
  importBoundaries: (countryId: string) => geo<Job>(`/countries/${id(countryId)}/boundaries`, 'POST'),
  rebuildRouting: () => geo<Job>('/routing-rebuild', 'POST'),
  buildTiles: () => geo<Job>('/tiles-build', 'POST'),

  jobs: (filter: { type?: string; status?: string }) => geo<Job[]>(`/jobs?${query({ limit: '50', ...filter })}`),
  activeJobs: () => geo<Job[]>('/jobs/active'),
  job: (jobId: string) => geo<Job>(`/jobs/${id(jobId)}`),
  cancelJob: (jobId: string) => geo(`/jobs/${id(jobId)}/cancel`, 'POST'),

  categories: () => data(console<{ data: Category[] }>('/categories')),
  places: (filter: { q?: string; category?: string; country?: string }) =>
    data(geo<{ data: CustomPlace[] }>(`/places?${query({ limit: String(PLACES_PER_REQUEST), ...filter })}`)),
  savePlaces: (country: string, items: CustomPlaceInput[]) =>
    geo<{ inserted: number; updated: number; outside: number }>('/places', 'POST', { country, items }),
  deletePlace: (externalId: string) => geo(`/places/${id(externalId)}`, 'DELETE'),

  dataSummary: (filter: DataFilter) => data(geo<{ data: DataSummary }>(`/map/summary?${query(filter)}`)),
  baseStyle: (theme: 'light' | 'dark') => geo<StyleSpecification>(`/map/style/${theme}?lang=${LANG}`),
};

/** Address of the tiles that hold the data, for the map to call. */
export const dataTiles = (layer: DataLayer | 'outside', filter: DataFilter) => `/v1/admin/geo/map/tiles/${layer}/{z}/{x}/{y}?${query(filter)}`;
