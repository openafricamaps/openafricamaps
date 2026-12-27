/** Au-delà, chercher toutes les possibilités prendrait trop de temps. */
const EXACT_STOPS = 13;

/** Un arrêt à faire avant un autre : on ne remet pas ce qu'on n'a pas encore. */
export interface Before {
  first: number;
  then: number;
}

export function respects(order: readonly number[], rules: readonly Before[]): boolean {
  const rank = new Map(order.map((stop, index) => [stop, index]));
  return rules.every(({ first, then }) => rank.get(first)! < rank.get(then)!);
}

/**
 * Le chemin le plus court qui passe par chaque arrêt, en respectant les règles.
 *
 * `cost[i][j]` va de i à j ; l'indice 0 est le livreur, les arrêts suivent. Un
 * trajet inconnu vaut `Infinity`. Rend les indices des arrêts, de 1 à n, dans
 * l'ordre. Exact jusqu'à treize arrêts ; au-delà, on va au plus proche permis.
 */
export function bestOrder(cost: readonly (readonly number[])[], rules: readonly Before[]): number[] {
  const count = cost.length - 1;
  if (count <= 0) return [];
  const needs = Array.from({ length: count }, () => 0);
  for (const { first, then } of rules) needs[then - 1]! |= 1 << (first - 1);
  return count <= EXACT_STOPS ? exact(cost, needs, count) : greedy(cost, needs, count);
}

/** Held et Karp : le meilleur chemin pour chaque groupe d'arrêts déjà faits. */
function exact(cost: readonly (readonly number[])[], needs: number[], count: number): number[] {
  const size = 1 << count;
  const best = new Float64Array(size * count).fill(Infinity);
  const from = new Int8Array(size * count).fill(-1);
  for (let stop = 0; stop < count; stop += 1) {
    if (needs[stop] === 0) best[(1 << stop) * count + stop] = penalty(cost[0]![stop + 1]!);
  }
  for (let done = 1; done < size; done += 1) {
    for (let last = 0; last < count; last += 1) {
      const so_far = best[done * count + last]!;
      if (so_far === Infinity) continue;
      for (let next = 0; next < count; next += 1) {
        if (done & (1 << next) || (needs[next]! & done) !== needs[next]) continue;
        const total = so_far + penalty(cost[last + 1]![next + 1]!);
        const slot = (done | (1 << next)) * count + next;
        if (total < best[slot]!) {
          best[slot] = total;
          from[slot] = last;
        }
      }
    }
  }
  let done = size - 1;
  let last = 0;
  for (let stop = 1; stop < count; stop += 1) {
    if (best[done * count + stop]! < best[done * count + last]!) last = stop;
  }
  const order: number[] = [];
  while (last >= 0) {
    order.unshift(last + 1);
    const previous = from[done * count + last]!;
    done &= ~(1 << last);
    last = previous;
  }
  return order;
}

function greedy(cost: readonly (readonly number[])[], needs: number[], count: number): number[] {
  const order: number[] = [];
  let done = 0;
  let here = 0;
  while (order.length < count) {
    let choice = -1;
    for (let stop = 0; stop < count; stop += 1) {
      if (done & (1 << stop) || (needs[stop]! & done) !== needs[stop]) continue;
      if (choice < 0 || cost[here]![stop + 1]! < cost[here]![choice + 1]!) choice = stop;
    }
    done |= 1 << choice;
    here = choice + 1;
    order.push(here);
  }
  return order;
}

/** Un trajet impossible coûte très cher, mais n'empêche pas de ranger les autres. */
const penalty = (value: number) => (Number.isFinite(value) ? value : 1e9);
