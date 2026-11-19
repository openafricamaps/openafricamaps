import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type { AvoidFeature, TransportMode } from '../routing.types';

export type RoutingEnginePreference = 'osrm' | 'valhalla' | 'auto';

const DEFAULT_TIMEOUT_MS = 10_000;

export function valhallaBaseUrl(): string | null {
  const raw = process.env.VALHALLA_BASE_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}

export function valhallaTimeoutMs(): number {
  const parsed = Number.parseInt(process.env.VALHALLA_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

export function configuredRoutingEngine(): RoutingEnginePreference {
  const raw = process.env.OAM_ROUTING_ENGINE?.trim().toLowerCase();
  if (raw === 'valhalla' || raw === 'auto') return raw;
  return 'osrm';
}

export function valhallaCostingForMode(mode: TransportMode): string {
  switch (mode) {
    case 'driving':
      return 'auto';
    case 'motorcycle':
      return 'motorcycle';
    case 'tricycle':
      return 'motor_scooter';
    case 'truck':
      return 'truck';
    case 'walking':
      return 'pedestrian';
    case 'cycling':
      return 'bicycle';
  }
}

export function valhallaCostingOptions(
  mode: TransportMode,
  avoid?: readonly AvoidFeature[],
): Record<string, Record<string, unknown>> | undefined {
  if (!avoid || avoid.length === 0) return undefined;
  const costing = valhallaCostingForMode(mode);
  const opts: Record<string, unknown> = {};
  for (const feature of avoid) {
    if (feature === 'tolls') opts.use_tolls = 0;
    else if (feature === 'ferries') opts.use_ferry = 0;
    else if (feature === 'highways') opts.use_highways = 0;
    else if (feature === 'unpaved') opts.exclude_unpaved = 1;
  }
  return Object.keys(opts).length > 0 ? { [costing]: opts } : undefined;
}

interface ValhallaErrorBody {
  error_code?: number;
  error?: string;
}

export async function postValhalla<T>(
  endpoint: string,
  payload: unknown,
): Promise<T> {
  const baseUrl = valhallaBaseUrl();
  if (!baseUrl) {
    throw PublicApiError.unavailable(
      PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
      'Valhalla routing engine is not configured (VALHALLA_BASE_URL unset).',
    );
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(valhallaTimeoutMs()),
    });
  } catch (error) {
    throw PublicApiError.unavailable(
      PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
      `Valhalla request failed (${endpoint}): ${String(error)}`,
    );
  }

  if (response.ok) {
    return (await response.json()) as T;
  }

  let errDetail = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as ValhallaErrorBody;
    if (body?.error) errDetail = body.error;
    if (
      response.status === 400 ||
      response.status === 404 ||
      body?.error_code === 171 ||
      body?.error_code === 442
    ) {
      throw PublicApiError.unprocessable(
        PublicErrorCode.NO_ROUTE_FOUND,
        `Valhalla could not find a route: ${errDetail}`,
      );
    }
  } catch (err) {
    if (err instanceof PublicApiError) throw err;
  }

  throw PublicApiError.unavailable(
    PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
    `Valhalla returned error (${endpoint}): ${errDetail}`,
  );
}
