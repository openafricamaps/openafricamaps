import { describe, expect, it } from 'vitest';
import { bestOrder, respects, type Before } from '../../src/domain/tour.js';

const lengthOf = (cost: number[][], order: number[]) =>
  order.reduce((total, stop, index) => total + cost[index ? order[index - 1]! : 0]![stop]!, 0);

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}

let state = 7;
const random = () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
const matrix = (size: number) =>
  Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i === j ? 0 : Math.round(random() * 1000))),
  );

describe('ordre d’une tournée', () => {
  it('ne va jamais à une arrivée avant son départ', () => {
    // Le client 2 est à côté du livreur, le commerce 1 est loin.
    const cost = [
      [0, 100, 1],
      [100, 0, 100],
      [1, 100, 0],
    ];
    expect(bestOrder(cost, [])).toEqual([2, 1]);
    expect(bestOrder(cost, [{ first: 1, then: 2 }])).toEqual([1, 2]);
  });

  it('trouve le meilleur ordre permis, comparé à toutes les possibilités', () => {
    for (let round = 0; round < 40; round += 1) {
      const count = 2 + (round % 5);
      const cost = matrix(count + 1);
      const rules: Before[] = [];
      for (let stop = 1; stop + 1 <= count; stop += 2) rules.push({ first: stop, then: stop + 1 });
      const order = bestOrder(cost, rules);
      const all = permutations(Array.from({ length: count }, (_, index) => index + 1));
      const shortest = Math.min(...all.filter((one) => respects(one, rules)).map((one) => lengthOf(cost, one)));
      expect(respects(order, rules)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(all[0]);
      expect(lengthOf(cost, order)).toBe(shortest);
    }
  });

  it('reste rapide et correct avec vingt arrêts', () => {
    const rules = Array.from({ length: 10 }, (_, index) => ({ first: index + 1, then: index + 11 }));
    const started = performance.now();
    const order = bestOrder(matrix(21), rules);
    expect(performance.now() - started).toBeLessThan(500);
    expect(new Set(order).size).toBe(20);
    expect(respects(order, rules)).toBe(true);
  });

  it('range quand même les autres arrêts si l’un d’eux est hors d’atteinte', () => {
    const cost = [
      [0, Infinity, 5],
      [Infinity, 0, Infinity],
      [5, Infinity, 0],
    ];
    expect([...bestOrder(cost, [])].sort()).toEqual([1, 2]);
    expect(bestOrder([[0]], [])).toEqual([]);
  });
});
