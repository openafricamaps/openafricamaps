import type { TransportMode } from '@openafricamaps/sdk';
import { MODES } from './labels';
import { oam } from './oam';
import { travelMode } from './state';
import { createStore } from './store';

interface Service {
  features: Record<string, boolean>;
  /** Null when the service does not say: every mode is then offered. */
  modes: TransportMode[] | null;
}

/** What the operator left on. Kept between visits, so that nothing flickers when the page opens. */
export const service = createStore<Service>({ features: {}, modes: null }, 'oam.service');

/** A feature the service does not mention is taken as on. */
export const has = (feature: string, { features } = service.get()): boolean => features[feature] !== false;

const SCREENS: Record<string, string> = {
  trajet: 'routing', navigation: 'navigation', tournee: 'routeOptimization', territoire: 'adminAreas', 'hors-ligne': 'offlineMaps',
  'outils/adresses': 'batchGeocoding', 'outils/trace': 'mapMatching', 'outils/image': 'staticMaps',
};
export const screenIsOn = (screen: string, current = service.get()): boolean => !SCREENS[screen] || has(SCREENS[screen], current);

export const modesOf = ({ modes }: Service) => (modes ? MODES.filter((mode) => modes.includes(mode.id)) : MODES);

export async function loadService(): Promise<void> {
  try {
    const { data } = await oam().capabilities();
    service.set({ features: data.features as Record<string, boolean>, modes: data.modes ?? null });
  } catch {
    return; // Offline or stopped: the last answer stays.
  }
  const offered = modesOf(service.get());
  if (offered.length && !offered.some((mode) => mode.id === travelMode.get().mode)) travelMode.set({ mode: offered[0].id });
}
