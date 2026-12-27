import type { Line, Point } from '@contract';
import { customType } from 'drizzle-orm/pg-core';

/**
 * Drizzle 0.45 perd le SRID de ses types géographiques, et PostGIS refuse alors
 * de mesurer des mètres. Ceux-ci écrivent et relisent du EWKB complet. Le type
 * précis (point, ligne) n'est pas dans la colonne : drizzle-kit le met entre
 * guillemets, et PostgreSQL le refuse.
 */

export const geoPoint = customType<{ data: Point; driverData: string }>({
  dataType: () => 'geography',
  toDriver: (point) => pointText(point),
  fromDriver: (raw) => {
    const [[longitude, latitude]] = readEwkb(raw) as [[number, number]];
    return { latitude, longitude };
  },
});

export const geoLine = customType<{ data: Line; driverData: string }>({
  dataType: () => 'geography',
  toDriver: (line) => lineText(line),
  fromDriver: (raw) => ({ type: 'LineString', coordinates: readEwkb(raw) }),
});

export function pointText({ latitude, longitude }: Point): string {
  return `SRID=4326;POINT(${longitude} ${latitude})`;
}

export function lineText(line: Line): string {
  return `SRID=4326;LINESTRING(${line.coordinates.map(([lng, lat]) => `${lng} ${lat}`).join(',')})`;
}

const WITH_SRID = 0x20000000;

/** Coordonnées d'un point ou d'une ligne, telles que PostGIS les envoie. */
export function readEwkb(hex: string): [number, number][] {
  const bytes = Buffer.from(hex, 'hex');
  const little = bytes.readUInt8(0) === 1;
  const uint = (at: number) => (little ? bytes.readUInt32LE(at) : bytes.readUInt32BE(at));
  const double = (at: number) => (little ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at));
  const type = uint(1);
  let at = type & WITH_SRID ? 9 : 5;
  let count = 1;
  if ((type & 0xff) === 2) {
    count = uint(at);
    at += 4;
  }
  return Array.from({ length: count }, (_, index) => [
    double(at + index * 16),
    double(at + index * 16 + 8),
  ]);
}
