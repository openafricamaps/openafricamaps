import type { RideStatus, Role } from '@contract';

export type Actor = Role | 'system';

/** Qui a le droit de faire passer une course d'un état à l'autre. */
const TRANSITIONS: Record<RideStatus, Partial<Record<RideStatus, readonly Actor[]>>> = {
  searching: {
    assigned: ['driver'],
    cancelled: ['client', 'admin'],
    unserved: ['system'],
  },
  assigned: {
    arrived: ['driver'],
    // Le chauffeur renonce : on cherche quelqu'un d'autre.
    searching: ['driver', 'admin'],
    cancelled: ['client', 'admin'],
  },
  arrived: {
    in_progress: ['driver'],
    // Le chauffeur, seulement si le client ne vient pas.
    cancelled: ['client', 'driver', 'admin'],
  },
  in_progress: {
    completed: ['driver'],
    cancelled: ['admin'],
  },
  completed: {},
  cancelled: {},
  unserved: {},
};

export const ACTIVE: readonly RideStatus[] = ['searching', 'assigned', 'arrived', 'in_progress'];
/** États où un chauffeur est engagé. */
export const ENGAGED: readonly RideStatus[] = ['assigned', 'arrived', 'in_progress'];

export class ForbiddenTransition extends Error {
  constructor(
    readonly from: RideStatus,
    readonly to: RideStatus,
    readonly actor: Actor,
  ) {
    super(`${actor} ne peut pas faire passer une course de ${from} à ${to}.`);
    this.name = 'ForbiddenTransition';
  }
}

export function canMove(from: RideStatus, to: RideStatus, actor: Actor): boolean {
  return TRANSITIONS[from][to]?.includes(actor) ?? false;
}

export function assertMove(from: RideStatus, to: RideStatus, actor: Actor): void {
  if (!canMove(from, to, actor)) throw new ForbiddenTransition(from, to, actor);
}

export function isActive(status: RideStatus): boolean {
  return ACTIVE.includes(status);
}

export function isEngaged(status: RideStatus): boolean {
  return ENGAGED.includes(status);
}
