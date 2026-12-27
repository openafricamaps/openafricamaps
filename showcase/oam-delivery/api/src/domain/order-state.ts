import type { OrderStatus } from '@contract';

export type Action =
  | 'accept'
  | 'refuse'
  | 'ready'
  | 'take'
  | 'leave'
  | 'at_pickup'
  | 'pick_up'
  | 'at_door'
  | 'deliver'
  | 'return'
  | 'cancel'
  | 'close';

export interface OrderFacts {
  status: OrderStatus;
  hasCourier: boolean;
  atPickup: boolean;
  atDoor: boolean;
}

interface Rule {
  from: OrderStatus[];
  /** Absent : l'étape ne change que la place du livreur. */
  to?: OrderStatus;
  /** Ce qu'il faut de plus que l'état. */
  when?: (order: OrderFacts) => boolean;
  /** Déjà fait. Un téléphone qui renvoie sa demande après une coupure n'a pas tort. */
  done: (order: OrderFacts) => boolean;
}

const BEFORE_PICKUP: OrderStatus[] = ['preparing', 'ready'];

const RULES: Record<Action, Rule> = {
  accept: { from: ['placed'], to: 'preparing', done: ({ status }) => status === 'preparing' },
  refuse: { from: ['placed', 'preparing'], to: 'refused', done: ({ status }) => status === 'refused' },
  ready: { from: ['preparing'], to: 'ready', done: ({ status }) => status === 'ready' },
  take: { from: BEFORE_PICKUP, when: ({ hasCourier }) => !hasCourier, done: () => false },
  leave: { from: BEFORE_PICKUP, when: ({ hasCourier }) => hasCourier, done: () => false },
  at_pickup: {
    from: BEFORE_PICKUP,
    when: ({ hasCourier }) => hasCourier,
    done: ({ atPickup }) => atPickup,
  },
  // Un commerçant occupé oublie parfois de dire « prêt » : le livreur part quand même.
  pick_up: {
    from: BEFORE_PICKUP,
    to: 'on_the_way',
    when: ({ hasCourier, atPickup }) => hasCourier && atPickup,
    done: ({ status }) => status === 'on_the_way' || status === 'delivered',
  },
  at_door: { from: ['on_the_way'], done: ({ atDoor }) => atDoor },
  deliver: {
    from: ['on_the_way'],
    to: 'delivered',
    when: ({ atDoor }) => atDoor,
    done: ({ status }) => status === 'delivered',
  },
  return: {
    from: ['on_the_way'],
    to: 'returned',
    when: ({ atDoor }) => atDoor,
    done: ({ status }) => status === 'returned',
  },
  cancel: {
    from: ['placed', 'preparing', 'ready', 'on_the_way'],
    to: 'cancelled',
    done: ({ status }) => status === 'cancelled',
  },
  // L'équipe ferme une commande reçue dont le code est perdu, même si le livreur n'a pas dit « arrivé ».
  close: { from: ['on_the_way'], to: 'delivered', done: ({ status }) => status === 'delivered' },
};

export class ForbiddenAction extends Error {}

/** L'étape suivante. `null` : elle est déjà faite, il n'y a rien à écrire. */
export function step(order: OrderFacts, action: Action): { status: OrderStatus } | null {
  const rule = RULES[action];
  if (rule.done(order)) return null;
  if (!rule.from.includes(order.status) || (rule.when && !rule.when(order))) {
    throw new ForbiddenAction(`${action} depuis ${order.status}`);
  }
  return { status: rule.to ?? order.status };
}

export const ENDED: OrderStatus[] = ['delivered', 'refused', 'cancelled', 'returned'];
export const isOver = (status: OrderStatus) => ENDED.includes(status);
