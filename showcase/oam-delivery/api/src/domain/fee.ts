import type { FeeLine, Tariff } from '@contract';

/** La plus petite pièce qu'on rend vraiment. */
const COIN = 25;

const km = (meters: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(meters / 1000);

/**
 * Frais de livraison : un prix de départ avec les premiers kilomètres, puis un
 * prix au kilomètre, arrondi à la pièce de 25 F.
 */
export function feeFor(tariff: Tariff, distanceMeters: number): { fee: number; lines: FeeLine[] } {
  const extra = Math.max(0, distanceMeters - tariff.includedMeters);
  const more = Math.ceil((extra / 1000) * tariff.perKm / COIN) * COIN;
  const lines: FeeLine[] = [
    { label: `Départ, ${km(tariff.includedMeters)} km compris`, amount: tariff.base },
  ];
  if (more > 0) lines.push({ label: `${km(extra)} km de plus`, amount: more });
  return { fee: tariff.base + more, lines };
}
