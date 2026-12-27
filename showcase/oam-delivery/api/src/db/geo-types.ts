import type { Line, Point, Polygon } from '@contract';
import { customType } from 'drizzle-orm/pg-core';

/**
 * Drizzle 0.45 perd le SRID de ses types géographiques, et PostGIS refuse alors
 * de mesurer des mètres. Ceux-ci écrivent et relisent du EWKB complet. Le type
 * précis (point, ligne) n'est pas dans la colonne : drizzle-kit le met entre
 * guillemets, et PostgreSQL le refuse.
 */

const geography = <T>(write: (value: T) => string, read: (rings: [Ring, ...Ring[]]) => T) =>
  customType<{ data: T; driverData: string }>({
    dataType: () => 'geography',
    toDriver: write,
    fromDriver: (raw) => read(readEwkb(raw)),
  });

export const geoPoint = geography<Point>(pointText, ([[[longitude, latitude]]]) => ({
  latitude,
  longitude,
}));

export const geoLine = geography<Line>(
  (line) => `SRID=4326;LINESTRING(${ringText(line.coordinates)})`,
  ([coordinates]) => ({ type: 'LineString', coordinates }),
);

export const geoPolygon = geography<Polygon>(
  (polygon) => `SRID=4326;POLYGON(${polygon.coordinates.map((ring) => `(${ringText(ring)})`).join(',')})`,
  (coordinates) => ({ type: 'Polygon', coordinates }),
);

export function pointText({ latitude, longitude }: Point): string {
  return `SRID=4326;POINT(${longitude} ${latitude})`;
}

const ringText = (ring: [number, number][]) => ring.map(([lng, lat]) => `${lng} ${lat}`).join(',');

type Ring = [[number, number], ...[number, number][]];
const WITH_SRID = 0x20000000;
const POINT = 1;
const POLYGON = 3;

/** Coordonnées telles que PostGIS les envoie : une suite par anneau, une seule pour un point ou une ligne. */
export function readEwkb(hex: string): [Ring, ...Ring[]] {
  const bytes = Buffer.from(hex, 'hex');
  const little = bytes.readUInt8(0) === 1;
  let at = 1;
  const uint = () => {
    const value = little ? bytes.readUInt32LE(at) : bytes.readUInt32BE(at);
    at += 4;
    return value;
  };
  const double = () => {
    const value = little ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at);
    at += 8;
    return value;
  };
  const points = (count: number) =>
    Array.from({ length: count }, (): [number, number] => [double(), double()]) as Ring;

  const header = uint();
  if (header & WITH_SRID) uint();
  const kind = header & 0xff;
  if (kind === POINT) return [points(1)];
  if (kind !== POLYGON) return [points(uint())];
  return Array.from({ length: uint() }, () => points(uint())) as [Ring, ...Ring[]];
}
