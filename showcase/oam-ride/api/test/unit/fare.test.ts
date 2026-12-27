import { describe, expect, it } from 'vitest';
import { DEFAULT_FARES } from '../../src/domain/default-fares.js';
import { finalPrice, isNight, priceOf } from '../../src/domain/fare.js';

const [moto, car] = DEFAULT_FARES as [(typeof DEFAULT_FARES)[0], (typeof DEFAULT_FARES)[0]];
const total = (fare: { lines: { amount: number }[] }) =>
  fare.lines.reduce((sum, line) => sum + line.amount, 0);

describe('priceOf', () => {
  it('additionne la prise en charge, la distance et la durée, puis arrondit à 50 F', () => {
    const fare = priceOf(moto, { distanceMeters: 6_007, durationSeconds: 450, hour: 10 });
    // 250 + 601 + 75 = 926
    expect(fare.amount).toBe(950);
    expect(fare.ceiling).toBe(1_150);
    expect(fare.night).toBe(false);
  });

  it('applique le minimum aux petites courses', () => {
    expect(priceOf(moto, { distanceMeters: 300, durationSeconds: 60, hour: 10 }).amount).toBe(500);
    expect(priceOf(car, { distanceMeters: 300, durationSeconds: 60, hour: 10 }).amount).toBe(1_000);
  });

  it('majore la nuit, de 22 h à 5 h', () => {
    const trip = { distanceMeters: 10_000, durationSeconds: 1_200 };
    const day = priceOf(car, { ...trip, hour: 21 });
    const night = priceOf(car, { ...trip, hour: 22 });
    expect(day.amount).toBe(3_250);
    expect(night.amount).toBe(4_100); // 3 250 × 1,25 = 4 063, arrondi
    expect(night.night).toBe(true);
    expect([21, 22, 0, 4, 5].map(isNight)).toEqual([false, true, true, true, false]);
  });

  it('donne un détail dont la somme est le prix', () => {
    for (const distanceMeters of [200, 1_234, 7_777, 25_400]) {
      for (const hour of [3, 12]) {
        for (const rule of DEFAULT_FARES) {
          const fare = priceOf(rule, { distanceMeters, durationSeconds: 777, hour });
          expect(total(fare)).toBe(fare.amount);
          expect(fare.amount % 50).toBe(0);
        }
      }
    }
  });
});

describe('finalPrice', () => {
  const trip = { distanceMeters: 6_000, durationSeconds: 600, hour: 10 };
  const quoted = priceOf(moto, trip);

  it('garde le prix annoncé quand rien n’a été mesuré', () => {
    expect(finalPrice(moto, quoted, { ...trip, drivenMeters: null })).toEqual(quoted);
  });

  it('suit la distance roulée, à la baisse comme à la hausse', () => {
    expect(finalPrice(moto, quoted, { ...trip, drivenMeters: 3_000 }).amount).toBe(650);
    expect(finalPrice(moto, quoted, { ...trip, drivenMeters: 6_600 }).amount).toBe(1_050);
  });

  it('ne dépasse jamais le plafond annoncé', () => {
    const fare = finalPrice(moto, quoted, { ...trip, drivenMeters: 40_000 });
    expect(fare.amount).toBe(quoted.ceiling);
    expect(total(fare)).toBe(fare.amount);
  });
});
