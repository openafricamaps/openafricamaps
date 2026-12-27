export interface Candidate {
  driverId: string;
  /** Distance à vol d'oiseau. */
  meters: number;
  /** Depuis quand le chauffeur attend, en millisecondes. */
  idleSince: number;
}

export interface Approach {
  driverId: string;
  seconds: number;
  meters: number;
}

/** Au-delà, le client n'attendra pas. */
export const MAX_APPROACH_SECONDS = 20 * 60;
/** Vitesse supposée quand OpenAfricaMaps ne répond pas : 18 km/h à vol d'oiseau. */
const FALLBACK_SPEED = 5;

/**
 * Range les chauffeurs par temps de trajet jusqu'au client, d'après la matrice
 * d'OpenAfricaMaps : le fleuve rend souvent le plus proche à vol d'oiseau plus
 * long à venir. À égalité, à une minute près, celui qui attend depuis le plus longtemps passe
 * devant.
 *
 * `table` est null quand le service est en panne : on se rabat sur la distance.
 */
export function rankByApproach(
  candidates: readonly Candidate[],
  table: {
    durations: ReadonlyArray<ReadonlyArray<number | null>>;
    distances: ReadonlyArray<ReadonlyArray<number | null>>;
  } | null,
): Approach[] {
  return candidates
    .map((candidate, index) => {
      const seconds = table
        ? (table.durations[index]?.[0] ?? null)
        : Math.round(candidate.meters / FALLBACK_SPEED);
      const meters = table ? (table.distances[index]?.[0] ?? candidate.meters) : candidate.meters;
      return { ...candidate, seconds, meters: Math.round(meters) };
    })
    .filter((one): one is typeof one & { seconds: number } => one.seconds !== null)
    .filter((one) => one.seconds <= MAX_APPROACH_SECONDS)
    .sort(
      (a, b) =>
        Math.floor(a.seconds / 60) - Math.floor(b.seconds / 60) ||
        a.idleSince - b.idleSince ||
        a.seconds - b.seconds,
    )
    .map(({ driverId, seconds, meters }) => ({ driverId, seconds: Math.round(seconds), meters }));
}
