import type { SizeClass, Tariff, VehicleKind } from '@contract';

/** Ce que veut dire chaque taille, en grammes au plus. */
export const SIZE_LIMITS: Record<SizeClass, number> = {
  small: 5_000,
  medium: 20_000,
  large: 100_000,
  bulky: 500_000,
  freight: 1_500_000,
};
export const SIZES = Object.keys(SIZE_LIMITS) as SizeClass[];

export function sizeOf(weightGrams: number): SizeClass {
  return SIZES.find((size) => weightGrams <= SIZE_LIMITS[size]) ?? 'freight';
}

export const canCarry = (tariff: Tariff, weightGrams: number) =>
  weightGrams <= tariff.maxWeightGrams;

/** Véhicules qui portent cette charge, du moins cher au plus cher. */
export function vehiclesFor(tariffs: readonly Tariff[], weightGrams: number): Tariff[] {
  return tariffs
    .filter((tariff) => canCarry(tariff, weightGrams))
    .sort((a, b) => a.base - b.base || a.perKm - b.perKm);
}

export const DEFAULT_TARIFFS: Tariff[] = [
  { vehicle: 'moto', base: 500, includedMeters: 2_000, perKm: 100, maxOrders: 5, maxWeightGrams: 25_000 },
  { vehicle: 'car', base: 1_500, includedMeters: 2_000, perKm: 250, maxOrders: 8, maxWeightGrams: 150_000 },
  { vehicle: 'tricycle', base: 2_000, includedMeters: 2_000, perKm: 300, maxOrders: 6, maxWeightGrams: 500_000 },
  { vehicle: 'truck', base: 6_000, includedMeters: 3_000, perKm: 600, maxOrders: 8, maxWeightGrams: 1_500_000 },
];

export const VEHICLES = DEFAULT_TARIFFS.map((tariff) => tariff.vehicle) as [VehicleKind, ...VehicleKind[]];
