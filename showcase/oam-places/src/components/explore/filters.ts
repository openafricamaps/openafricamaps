import type { Position } from '@/domain/place';

/** Ce que l'adresse de la page dit de la recherche. */
export interface Filters {
  section?: string;
  text?: string;
  locality?: { id: string; name: string };
  open?: boolean;
}

export interface View {
  center: Position;
  zoom: number;
}

export interface Landmark {
  name: string;
  position: Position;
}

export const DEFAULT_ZOOM = 14;

export function explorePath(filters: Filters, view?: View, extra: { me?: Position; address?: Landmark } = {}): string {
  const params = new URLSearchParams();
  if (filters.section) params.set('rubrique', filters.section);
  if (filters.text) params.set('q', filters.text);
  if (filters.locality) params.set('quartier', filters.locality.id);
  if (filters.open) params.set('ouvert', '1');
  if (extra.address) params.set('adresse', extra.address.name);
  if (view) {
    params.set('centre', `${view.center.latitude.toFixed(5)},${view.center.longitude.toFixed(5)}`);
    params.set('zoom', view.zoom.toFixed(1));
  }
  const search = params.toString().replaceAll('%2C', ',');
  return search ? `/carte?${search}` : '/carte';
}
