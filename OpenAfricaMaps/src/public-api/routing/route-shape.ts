import { flatDistanceMeters } from './route-geometry';

/**
 * Contrôles de forme sur un itinéraire, avant de le proposer.
 *
 * ─── POURQUOI CE FICHIER EXISTE ──────────────────────────────────────────────
 *
 * Un itinéraire peut être valide — il relie bien A à B, il suit des routes
 * réelles — et rester impossible à afficher. Le cas rencontré : un parcours qui
 * descend une rue, fait demi-tour et remonte par la même. Aller et retour se
 * superposant au pixel près, l'utilisateur ne voit qu'un trait qui part sur le
 * côté et s'arrête net, et lit un « itinéraire coupé ».
 *
 * Aucun contrôle de LONGUEUR n'attrape ce cas : un demi-tour de six cents
 * mètres n'allonge le trajet que de quelques pour cent. Il faut regarder la
 * géométrie.
 *
 * ─── CE QUE CE CONTRÔLE EST, ET N'EST PAS ────────────────────────────────────
 *
 * Aujourd'hui l'API se contente de transmettre les alternatives d'OSRM, qui ne
 * se replient pas sur elles-mêmes — mesuré à 0,7 % au pire. Ce contrôle est
 * donc une ASSURANCE, pas la correction d'un défaut observé ici : il protège le
 * jour où l'on fabriquera des alternatives par points de passage, ou l'on
 * changera de moteur.
 */
/**
 * Part du parcours empruntée DEUX FOIS, entre 0 et 1.
 *
 * Attend des coordonnées GeoJSON, donc `[longitude, latitude]`.
 *
 * L'écart minimal en indices évite de compter comme demi-tour ce qui n'est
 * qu'un rond-point ou une épingle : deux points voisins d'un tracé sont
 * forcément proches dans l'espace.
 *
 * Mesuré sur un trajet réel de Bamako : les parcours sains tombent entre 0 et
 * 3,6 %, celui qui produisait l'impasse à 16,9 %. La séparation est franche.
 */
export function selfOverlapRatio(coordinates: [number, number][]): number {
  if (!coordinates || coordinates.length < 4) return 0;

  const MAX_SAMPLES = 300;
  const MIN_INDEX_GAP = 12;
  const NEAR_METERS = 20;

  const step = Math.max(1, Math.floor(coordinates.length / MAX_SAMPLES));
  const points: [number, number][] = [];
  for (let i = 0; i < coordinates.length; i += step) {
    const point = coordinates[i];
    if (Number.isFinite(point?.[0]) && Number.isFinite(point?.[1]))
      points.push(point);
  }
  if (points.length <= MIN_INDEX_GAP) return 0;

  let doubled = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    for (let j = i + MIN_INDEX_GAP; j < points.length; j++) {
      const b = points[j];
      // GeoJSON : [lng, lat].
      if (flatDistanceMeters(a[1], a[0], b[1], b[0]) <= NEAR_METERS) {
        doubled++;
        break;
      }
    }
  }
  return doubled / points.length;
}

/**
 * Au-delà, le parcours se replie sur lui-même et n'est plus présentable.
 *
 * Placé bien au-dessus du bruit mesuré sur les parcours sains (3,6 % au pire)
 * et bien en dessous du cas fautif (16,9 %).
 */
export const MAX_SELF_OVERLAP_RATIO = 0.08;

/** Un itinéraire repliable sur lui-même ne doit pas être proposé. */
export function foldsBackOnItself(coordinates: [number, number][]): boolean {
  return selfOverlapRatio(coordinates) > MAX_SELF_OVERLAP_RATIO;
}

/**
 * Écarte les ALTERNATIVES qui se replient, en gardant toujours la première.
 *
 * Le recommandé n'est jamais retiré : mieux vaut un itinéraire discutable que
 * pas d'itinéraire du tout, et l'appelant a demandé un trajet, pas un avis.
 */
export function dropFoldedAlternatives<
  T extends { geometry: { coordinates: [number, number][] } },
>(routes: T[]): T[] {
  if (routes.length <= 1) return routes;
  const [primary, ...alternatives] = routes;
  return [
    primary,
    ...alternatives.filter((r) => !foldsBackOnItself(r.geometry.coordinates)),
  ];
}
