import { describe, expect, it } from 'vitest';
import { feeFor } from '../../src/domain/fee.js';
import { DEFAULT_TARIFFS, sizeOf, vehiclesFor } from '../../src/domain/load.js';

const moto = DEFAULT_TARIFFS.find((tariff) => tariff.vehicle === 'moto')!;

describe('frais de livraison', () => {
  it('garde le prix de départ dans les premiers kilomètres', () => {
    expect(feeFor(moto, 0).fee).toBe(500);
    expect(feeFor(moto, 2_000)).toEqual({
      fee: 500,
      lines: [{ label: 'Départ, 2 km compris', amount: 500 }],
    });
  });

  it('ajoute les kilomètres en plus, arrondis à la pièce de 25 F', () => {
    expect(feeFor(moto, 2_010).fee).toBe(525);
    expect(feeFor(moto, 5_430)).toEqual({
      fee: 850,
      lines: [
        { label: 'Départ, 2 km compris', amount: 500 },
        { label: '3,4 km de plus', amount: 350 },
      ],
    });
  });

  it('a des lignes qui font toujours le total', () => {
    for (const tariff of DEFAULT_TARIFFS) {
      for (let meters = 0; meters < 30_000; meters += 777) {
        const { fee, lines } = feeFor(tariff, meters);
        expect(lines.reduce((sum, line) => sum + line.amount, 0)).toBe(fee);
        expect(fee % 25).toBe(0);
      }
    }
  });
});

describe('charge et véhicule', () => {
  it('donne une taille à un poids', () => {
    expect([0, 5_000, 5_001, 90_000, 400_000, 2_000_000].map(sizeOf)).toEqual([
      'small',
      'small',
      'medium',
      'large',
      'bulky',
      'freight',
    ]);
  });

  it('propose les véhicules assez grands, du moins cher au plus cher', () => {
    const kinds = (grams: number) => vehiclesFor(DEFAULT_TARIFFS, grams).map((t) => t.vehicle);
    expect(kinds(2_000)).toEqual(['moto', 'car', 'tricycle', 'truck']);
    expect(kinds(50_000)).toEqual(['car', 'tricycle', 'truck']);
    expect(kinds(300_000)).toEqual(['tricycle', 'truck']);
    expect(kinds(1_500_000)).toEqual(['truck']);
    expect(kinds(1_500_001)).toEqual([]);
  });
});
