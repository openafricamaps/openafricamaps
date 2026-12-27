import { describe, expect, it } from 'vitest';
import type { Hours } from '@contract';
import { openState } from '../../src/domain/hours.js';
import { normalizePhone } from '../../src/domain/phone.js';

const week = (span: Hours[number]): Hours => Array.from({ length: 7 }, () => span);
// Le 21 décembre 2026 est un lundi ; Bamako est à l'heure UTC.
const at = (day: number, time: string) => new Date(`2026-12-${20 + day}T${time}:00Z`);
const state = (hours: Hours, when: Date) => openState(hours, when, 'Africa/Bamako');

describe('horaires', () => {
  const lunch = week([{ from: '08:00', to: '14:00' }, { from: '18:00', to: '22:30' }]);

  it('dit jusqu’à quand c’est ouvert', () => {
    expect(state(lunch, at(1, '09:30'))).toEqual({ open: true, closesAt: '14:00', opensAt: null });
    expect(state(lunch, at(1, '14:00'))).toEqual({ open: false, closesAt: null, opensAt: '18:00' });
  });

  it('dit quand ça rouvre, le lendemain ou plus tard', () => {
    expect(state(lunch, at(1, '23:00')).opensAt).toBe('demain 08:00');
    const weekdays: Hours = [...week([{ from: '08:00', to: '17:00' }]).slice(0, 5), [], []];
    expect(state(weekdays, at(5, '18:00')).opensAt).toBe('lundi 08:00');
    expect(state(weekdays, at(7, '18:00')).opensAt).toBe('demain 08:00');
  });

  it('reste ouvert après minuit', () => {
    const night = week([{ from: '18:00', to: '02:00' }]);
    expect(state(night, at(2, '01:30'))).toEqual({ open: true, closesAt: '02:00', opensAt: null });
    expect(state(night, at(2, '02:00')).open).toBe(false);
    // Le dimanche soir déborde sur le lundi.
    expect(state([[], [], [], [], [], [], [{ from: '20:00', to: '03:00' }]], at(1, '01:00'))).toEqual({
      open: true,
      closesAt: '03:00',
      opensAt: null,
    });
  });

  it('relie deux plages qui se touchent', () => {
    const split = week([{ from: '06:00', to: '12:00' }, { from: '12:00', to: '20:00' }]);
    expect(state(split, at(1, '07:00')).closesAt).toBe('20:00');
  });

  it('comprend « toujours ouvert » et « jamais ouvert »', () => {
    expect(state(week([{ from: '00:00', to: '00:00' }]), at(3, '04:00'))).toEqual({
      open: true,
      closesAt: null,
      opensAt: null,
    });
    expect(state(week([]), at(3, '04:00'))).toEqual({ open: false, closesAt: null, opensAt: null });
  });
});

describe('numéros', () => {
  it('accepte les formes courantes du Mali', () => {
    for (const raw of ['76 12 34 56', '76123456', '+223 76 12 34 56', '00223 76.12.34.56']) {
      expect(normalizePhone(raw)).toBe('+22376123456');
    }
    expect(normalizePhone('+221 77 123 45 67')).toBe('+221771234567');
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('+22312345678')).toBeNull();
  });
});
