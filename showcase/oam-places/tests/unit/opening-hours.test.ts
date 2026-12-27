import { describe, expect, it } from 'vitest';
import {
  describeStatus,
  describeWeek,
  formatDay,
  formatTime,
  hoursStatus,
  isOpenAt,
  localMoment,
  parseHours,
  writeHours,
} from '@/domain/opening-hours';

const BAMAKO = 'Africa/Bamako';
/** 2026-12-21 est un lundi ; Bamako est à l'heure UTC. */
const at = (day: number, time: string) => new Date(`2026-12-${21 + day}T${time}:00Z`);

describe('lire les horaires d’OpenStreetMap', () => {
  it('lit les jours, les plages et les règles qui se suivent', () => {
    const week = parseHours('Mo-Fr 08:00-12:00,15:00-18:30; Sa 09:00-13:00')!;
    expect(week[0]).toEqual([{ start: 480, end: 720 }, { start: 900, end: 1110 }]);
    expect(week[5]).toEqual([{ start: 540, end: 780 }]);
    expect(week[6]).toEqual([]);
  });

  it('comprend 24/7, off et l’absence de jours', () => {
    expect(parseHours('24/7')!.every((day) => day[0]!.end === 1440)).toBe(true);
    expect(parseHours('Mo-Su 08:00-20:00; Su off')![6]).toEqual([]);
    expect(parseHours('08:00-20:00')![3]).toEqual([{ start: 480, end: 1200 }]);
  });

  it('rend null quand il ne comprend pas, sans deviner', () => {
    for (const raw of [null, '', 'sur rendez-vous', 'Mo-Fr 8h-18h', 'sunrise-sunset']) {
      expect(parseHours(raw)).toBeNull();
    }
  });
});

describe('ouvert ou fermé', () => {
  it('suit l’heure de la ville, pas celle du serveur', () => {
    expect(localMoment(at(0, '23:30'), 'Africa/Nairobi')).toEqual({ day: 1, minute: 150 });
    expect(isOpenAt('Mo 08:00-18:00', at(0, '17:59'), BAMAKO)).toBe(true);
    expect(isOpenAt('Mo 08:00-18:00', at(0, '18:00'), BAMAKO)).toBe(false);
  });

  it('garde ouvert après minuit un lieu qui ferme à 2 h', () => {
    const raw = 'Fr 20:00-02:00';
    expect(isOpenAt(raw, at(5, '01:30'), BAMAKO)).toBe(true);
    expect(isOpenAt(raw, at(5, '02:30'), BAMAKO)).toBe(false);
  });

  it('distingue inconnu de fermé', () => {
    expect(isOpenAt(null, at(0, '12:00'), BAMAKO)).toBeNull();
  });

  it('dit la suite en français', () => {
    const week = parseHours('Mo-Fr 08:00-18:00')!;
    const say = (day: number, time: string) => describeStatus(hoursStatus(week, at(day, time), BAMAKO), day);
    expect(say(0, '10:00')).toBe('Ouvert jusqu’à 18 h');
    expect(say(0, '07:00')).toBe('Fermé, ouvre à 8 h');
    expect(say(0, '19:00')).toBe('Fermé, ouvre demain à 8 h');
    expect(say(4, '19:00')).toBe('Fermé, ouvre lundi à 8 h');
    expect(describeStatus(hoursStatus(parseHours('24/7')!, at(2, '03:00'), BAMAKO), 2)).toBe('Ouvert jour et nuit');
  });
});

describe('écrire les horaires', () => {
  it('réunit les jours semblables et relit ce qu’il écrit', () => {
    for (const raw of ['Mo-Sa 08:00-18:00', 'Mo-Fr 08:00-12:00,15:00-18:00; Sa 09:00-13:00', '24/7', 'Fr 20:00-02:00']) {
      const week = parseHours(raw)!;
      expect(parseHours(writeHours(week))).toEqual(week);
    }
    expect(writeHours(parseHours('Mo-Sa 08:00-18:00')!)).toBe('Mo-Sa 08:00-18:00');
    expect(writeHours([[], [], [], [], [], [], []])).toBeNull();
  });

  it('se lit en peu de lignes', () => {
    expect(describeWeek(parseHours('Mo-Sa 08:00-21:00')!)).toEqual(['Lundi à samedi, 8 h – 21 h', 'Dimanche, fermé']);
    expect(describeWeek(parseHours('24/7')!)).toEqual(['Tous les jours, 24 h sur 24']);
    expect(formatTime(510)).toBe('8 h 30');
    expect(formatDay([])).toBe('Fermé');
  });
});
