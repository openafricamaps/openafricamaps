import type { RouteManeuver } from '@openafricamaps/sdk';
import { arrowAngle, orderOf } from '@/lib/orders';

const maneuver = (over: Partial<RouteManeuver>) => ({ type: 'turn', ...over }) as RouteManeuver;
const goal = 'Grande Mosquée de Bamako';

it.each([
  [maneuver({ modifier: 'left', streetName: 'Boulevard du Peuple' }), 'Tournez à gauche sur Boulevard du Peuple'],
  [maneuver({ modifier: 'right', streetName: '214' }), 'Tournez à droite sur la rue 214'],
  [maneuver({ modifier: 'straight' }), 'Continuez tout droit'],
  [maneuver({ type: 'roundabout', exit: 1 }), 'Au rond-point, prenez la 1re sortie'],
  [maneuver({ type: 'roundabout', exit: 3 }), 'Au rond-point, prenez la 3e sortie'],
  [maneuver({ type: 'depart' }), `Partez vers ${goal}`],
  [maneuver({ type: 'arrive' }), `Vous arrivez : ${goal}`],
])('dit la manœuvre au « vous », sans distance', (step, expected) => {
  expect(orderOf(step, goal)).toBe(expected);
});

it('cite un repère quand la rue n’a pas de nom', () => {
  const step = maneuver({
    modifier: 'left',
    landmark: { name: 'Station Total', position: 'after' } as RouteManeuver['landmark'],
  });
  expect(orderOf(step, goal)).toBe('Tournez à gauche, après Station Total');
});

it('oriente la flèche', () => {
  expect(arrowAngle({ type: 'turn', modifier: 'left' })).toBe(-90);
  expect(arrowAngle({ type: 'arrive', modifier: 'left' })).toBe(0);
});
