import type { Fare, FareLine, FareRule } from '@contract';

/** Les pièces de 25 F se font rares : on arrondit à 50. */
const STEP = 50;
/** Le client ne paie jamais plus de 20 % au-dessus du prix annoncé. */
const CEILING = 1.2;
const NIGHT_FROM = 22;
const NIGHT_TO = 5;

export interface Trip {
  distanceMeters: number;
  durationSeconds: number;
  /** Heure locale de la commande, de 0 à 23. */
  hour: number;
}

/** Prix d'un trajet, avec le détail de ce qui le compose. La somme des lignes est le prix. */
export function priceOf(rule: FareRule, trip: Trip): Fare {
  const km = trip.distanceMeters / 1000;
  const minutes = trip.durationSeconds / 60;
  const lines: FareLine[] = [
    { label: 'Prise en charge', amount: rule.base },
    { label: `Distance, ${format(km)} km`, amount: Math.round(km * rule.perKm) },
    { label: `Durée, ${Math.round(minutes)} min`, amount: Math.round(minutes * rule.perMinute) },
  ];
  const night = isNight(trip.hour) && rule.nightPercent > 0;
  if (night) {
    lines.push({
      label: `Nuit, + ${rule.nightPercent} %`,
      amount: Math.round((sum(lines) * rule.nightPercent) / 100),
    });
  }
  if (sum(lines) < rule.minimum) {
    lines.push({ label: 'Prix minimum', amount: rule.minimum - sum(lines) });
  }
  const amount = roundUp(sum(lines));
  if (amount !== sum(lines)) lines.push({ label: 'Arrondi', amount: amount - sum(lines) });
  return { amount, ceiling: roundUp(amount * CEILING), night, lines };
}

/**
 * Prix à payer : celui de la distance roulée, sans jamais dépasser le plafond
 * annoncé. La durée reste celle de l'estimation, pour que le client ne paie pas
 * les embouteillages. Sans mesure fiable, le prix annoncé est gardé.
 */
export function finalPrice(
  rule: FareRule,
  quoted: Fare,
  trip: Trip & { drivenMeters: number | null },
): Fare {
  if (trip.drivenMeters === null) return quoted;
  const fare = priceOf(rule, { ...trip, distanceMeters: trip.drivenMeters });
  if (fare.amount <= quoted.ceiling) return { ...fare, ceiling: quoted.ceiling };
  return {
    ...fare,
    amount: quoted.ceiling,
    ceiling: quoted.ceiling,
    lines: [...fare.lines, { label: 'Plafond annoncé', amount: quoted.ceiling - fare.amount }],
  };
}

export function isNight(hour: number): boolean {
  return hour >= NIGHT_FROM || hour < NIGHT_TO;
}

function roundUp(amount: number): number {
  return Math.ceil(Math.round(amount) / STEP) * STEP;
}

function sum(lines: FareLine[]): number {
  return lines.reduce((total, line) => total + line.amount, 0);
}

function format(km: number): string {
  return km.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}
