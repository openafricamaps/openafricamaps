import type { RouteManeuver } from '@openafricamaps/sdk';

/**
 * La consigne d'une manœuvre, sans sa distance : l'écran l'affiche à part, et la
 * voix la dit au bon moment. Celle du service tutoie et contient une distance
 * calculée au départ, qui contredit la distance mesurée.
 */
export function orderOf(maneuver: RouteManeuver, goal: string): string {
  const { type, modifier, exit, landmark } = maneuver;
  // Bien des rues de Bamako n'ont qu'un numéro.
  const streetName = /^\d+$/.test(maneuver.streetName ?? '') ? `la rue ${maneuver.streetName}` : maneuver.streetName;
  if (type === 'arrive') return `Vous arrivez : ${goal}`;
  if (type === 'depart') return streetName ? `Partez sur ${streetName}` : `Partez vers ${goal}`;
  const order =
    type === 'roundabout'
      ? exit
        ? `Au rond-point, prenez la ${exit === 1 ? '1re' : `${exit}e`} sortie`
        : 'Prenez le rond-point'
      : modifier === undefined || modifier === 'straight'
        ? 'Continuez tout droit'
        : ORDERS[modifier];
  if (streetName) return `${order} sur ${streetName}`;
  if (landmark) return `${order}, ${WHERE[landmark.position]} ${landmark.name}`;
  return order;
}

const ORDERS: Record<Exclude<NonNullable<RouteManeuver['modifier']>, 'straight'>, string> = {
  left: 'Tournez à gauche',
  right: 'Tournez à droite',
  'slight left': 'Serrez à gauche',
  'slight right': 'Serrez à droite',
  'sharp left': 'Tournez franchement à gauche',
  'sharp right': 'Tournez franchement à droite',
  uturn: 'Faites demi-tour',
};

const WHERE = { after: 'après', before: 'juste avant', at: 'au niveau de' } as const;

/** L'angle d'une flèche pour cette manœuvre : 0 va tout droit. */
export function arrowAngle({ type, modifier }: Pick<RouteManeuver, 'type' | 'modifier'>): number {
  if (type === 'arrive' || type === 'depart' || !modifier) return 0;
  return ANGLES[modifier];
}

const ANGLES: Record<NonNullable<RouteManeuver['modifier']>, number> = {
  straight: 0,
  'slight right': 40,
  right: 90,
  'sharp right': 135,
  uturn: 180,
  'sharp left': -135,
  left: -90,
  'slight left': -40,
};
