import { describe, expect, it } from 'vitest';
import type { RideStatus } from '@contract';
import { assertMove, canMove, ForbiddenTransition, type Actor } from '../../src/domain/ride-state.js';

const STATUSES: RideStatus[] = [
  'searching',
  'assigned',
  'arrived',
  'in_progress',
  'completed',
  'cancelled',
  'unserved',
];
const ACTORS: Actor[] = ['client', 'driver', 'admin', 'system'];

/** Le tableau complet, écrit à la main : toute autre transition est refusée. */
const ALLOWED = [
  'searching>assigned:driver',
  'searching>cancelled:client',
  'searching>cancelled:admin',
  'searching>unserved:system',
  'assigned>arrived:driver',
  'assigned>searching:driver',
  'assigned>searching:admin',
  'assigned>cancelled:client',
  'assigned>cancelled:admin',
  'arrived>in_progress:driver',
  'arrived>cancelled:client',
  'arrived>cancelled:driver',
  'arrived>cancelled:admin',
  'in_progress>completed:driver',
  'in_progress>cancelled:admin',
];

describe('cycle de vie d’une course', () => {
  it('n’accepte que les transitions prévues, par les bonnes personnes', () => {
    const accepted = STATUSES.flatMap((from) =>
      STATUSES.flatMap((to) =>
        ACTORS.filter((actor) => canMove(from, to, actor)).map((actor) => `${from}>${to}:${actor}`),
      ),
    );
    expect(accepted.sort()).toEqual([...ALLOWED].sort());
  });

  it('refuse en disant pourquoi', () => {
    expect(() => assertMove('completed', 'in_progress', 'driver')).toThrow(ForbiddenTransition);
    expect(() => assertMove('in_progress', 'cancelled', 'client')).toThrow(/client/);
  });
});
