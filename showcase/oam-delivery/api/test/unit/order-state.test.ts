import { describe, expect, it } from 'vitest';
import type { OrderStatus } from '@contract';
import { ENDED, ForbiddenAction, step, type Action, type OrderFacts } from '../../src/domain/order-state.js';

const order = (status: OrderStatus, more: Partial<OrderFacts> = {}): OrderFacts => ({
  status,
  hasCourier: false,
  atPickup: false,
  atDoor: false,
  ...more,
});

describe('étapes d’une commande', () => {
  it('va du commerce à la porte', () => {
    expect(step(order('placed'), 'accept')).toEqual({ status: 'preparing' });
    expect(step(order('preparing'), 'take')).toEqual({ status: 'preparing' });
    expect(step(order('preparing', { hasCourier: true }), 'ready')).toEqual({ status: 'ready' });
    expect(step(order('ready', { hasCourier: true }), 'at_pickup')).toEqual({ status: 'ready' });
    expect(step(order('ready', { hasCourier: true, atPickup: true }), 'pick_up')).toEqual({
      status: 'on_the_way',
    });
    expect(step(order('on_the_way'), 'at_door')).toEqual({ status: 'on_the_way' });
    expect(step(order('on_the_way', { atDoor: true }), 'deliver')).toEqual({ status: 'delivered' });
  });

  it('laisse partir le livreur quand le commerçant a oublié de dire « prêt »', () => {
    const waiting = order('preparing', { hasCourier: true, atPickup: true });
    expect(step(waiting, 'pick_up')).toEqual({ status: 'on_the_way' });
  });

  it('laisse l’équipe fermer une commande en route, sans l’étape « arrivé »', () => {
    expect(step(order('on_the_way'), 'close')).toEqual({ status: 'delivered' });
    expect(step(order('delivered'), 'close')).toBeNull();
    expect(() => step(order('ready', { hasCourier: true }), 'close')).toThrow(ForbiddenAction);
  });

  it('ne refait pas une étape renvoyée après une coupure', () => {
    expect(step(order('preparing'), 'accept')).toBeNull();
    expect(step(order('on_the_way'), 'pick_up')).toBeNull();
    expect(step(order('delivered'), 'deliver')).toBeNull();
    expect(step(order('ready', { hasCourier: true, atPickup: true }), 'at_pickup')).toBeNull();
  });

  it.each<[Action, OrderFacts]>([
    ['deliver', order('on_the_way')],
    ['return', order('on_the_way')],
    ['pick_up', order('ready', { hasCourier: true })],
    ['take', order('ready', { hasCourier: true })],
    ['take', order('placed')],
    ['leave', order('on_the_way', { hasCourier: true })],
    ['refuse', order('ready')],
    ['ready', order('placed')],
  ])('refuse « %s » au mauvais moment', (action, facts) => {
    expect(() => step(facts, action)).toThrow(ForbiddenAction);
  });

  it('ne rouvre jamais une commande terminée', () => {
    const actions: Action[] = ['accept', 'ready', 'take', 'leave', 'at_door', 'cancel', 'return', 'refuse', 'close'];
    for (const status of ENDED) {
      for (const action of actions) {
        const facts = order(status, { hasCourier: true, atPickup: true, atDoor: true });
        let after: OrderStatus = status;
        try {
          after = step(facts, action)?.status ?? status;
        } catch (error) {
          expect(error).toBeInstanceOf(ForbiddenAction);
        }
        expect(after).toBe(status);
      }
    }
  });
});
