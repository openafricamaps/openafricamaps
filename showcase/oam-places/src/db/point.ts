import { sql } from 'drizzle-orm';
import { customType } from 'drizzle-orm/pg-core';
import type { Position } from '@/domain/place';

/** Lit un point EWKB en hexadécimal, tel que PostGIS le rend. */
export function parsePoint(hex: string): Position {
  const bytes = Buffer.from(hex, 'hex');
  const little = bytes.readUInt8(0) === 1;
  const type = little ? bytes.readUInt32LE(1) : bytes.readUInt32BE(1);
  const offset = type & 0x20000000 ? 9 : 5;
  const read = (at: number) => (little ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at));
  return { longitude: read(offset), latitude: read(offset + 8) };
}

/**
 * Un point PostGIS en WGS 84. Le type `geometry` de Drizzle 0.45 oublie le
 * SRID dans la migration et à l'écriture.
 */
export const point = customType<{ data: Position; driverData: string }>({
  dataType: () => 'geometry(Point, 4326)',
  toDriver: ({ latitude, longitude }) =>
    sql`ST_SetSRID(ST_MakePoint(${longitude}::float8, ${latitude}::float8), 4326)`,
  fromDriver: parsePoint,
});
