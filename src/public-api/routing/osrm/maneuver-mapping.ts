import type {
  ManeuverImportance,
  RouteManeuver,
} from '../route-maneuver.types';

/** Vocabulaire OSRM des manœuvres vers le contrat public. */

export function mapType(raw?: string): RouteManeuver['type'] {
  switch ((raw ?? '').toLowerCase()) {
    case 'depart':
      return 'depart';
    case 'arrive':
      return 'arrive';
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
    case 'exit roundabout':
    case 'exit rotary':
      return 'roundabout';
    case 'fork':
      return 'fork';
    case 'merge':
      return 'merge';
    case 'on ramp':
    case 'off ramp':
      return 'ramp';
    case 'turn':
    case 'end of road':
    case 'new name':
      return 'turn';
    default:
      return 'continue';
  }
}

export function mapModifier(raw?: string): RouteManeuver['modifier'] {
  const value = (raw ?? '').toLowerCase();
  const allowed: RouteManeuver['modifier'][] = [
    'left',
    'right',
    'slight left',
    'slight right',
    'sharp left',
    'sharp right',
    'straight',
    'uturn',
  ];
  return allowed.includes(value as RouteManeuver['modifier'])
    ? (value as RouteManeuver['modifier'])
    : undefined;
}

/**
 * Cap OSRM (0-359) vers le contrat public.
 *
 * `0` est une valeur nord VALIDE, à ne surtout pas confondre avec « absent » :
 * `??` laisserait passer `0`, un `if (!value)` l'écarterait à tort. D'où le
 * test explicite sur le type et la plage plutôt qu'une valeur par défaut.
 */
export function normalizeBearing(raw: unknown): number | undefined {
  return typeof raw === 'number' &&
    Number.isFinite(raw) &&
    raw >= 0 &&
    raw < 360
    ? Math.round(raw)
    : undefined;
}

export function importanceOf(
  type: RouteManeuver['type'],
  modifier: RouteManeuver['modifier'],
): ManeuverImportance {
  if (type === 'arrive') return 'critical';
  if (modifier === 'uturn') return 'critical';
  if (type === 'roundabout') return 'important';
  if (isStrongTurn(modifier)) return 'important';
  if (type === 'fork' || type === 'merge' || type === 'ramp') return 'normal';
  if (type === 'depart') return 'normal';
  return 'low';
}

export function isStrongTurn(modifier?: string): boolean {
  return (
    modifier === 'left' ||
    modifier === 'right' ||
    modifier === 'sharp left' ||
    modifier === 'sharp right'
  );
}

export function isOpposite(a?: string, b?: string): boolean {
  const left = (m?: string) => !!m && m.includes('left');
  const right = (m?: string) => !!m && m.includes('right');
  return (left(a) && right(b)) || (right(a) && left(b));
}
