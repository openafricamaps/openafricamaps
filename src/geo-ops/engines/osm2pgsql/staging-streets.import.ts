import { PrismaService } from '../../../prisma/prisma.service';
import type { ImportContext, ImportOutcome } from '../import-engine.types';

/**
 * `highway=*` values kept as streets. Footways, paths and tracks are left out:
 * they rarely carry a name people search for, and they would flood results.
 */
const STREET_CLASSES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'service',
  'pedestrian',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
];

/**
 * Named roads of the country, from `osm_staging` (osm2pgsql default output,
 * `--latlong --multi-geometry`) into `streets`, one row per OSM way.
 *
 * The extract is a rectangle-ish area that overlaps neighbours, so only ways
 * intersecting the country's boundary are kept when it is known. Ways absent
 * from this run are deleted afterwards: the table mirrors OSM.
 */
export async function importStreets(
  prisma: PrismaService,
  context: ImportContext,
  outcome: ImportOutcome,
): Promise<void> {
  await context.log('Named streets…');

  const written = await prisma.$queryRaw<Array<{ inserted: boolean }>>`
    INSERT INTO streets (
      id, "countryId", name, "nameNormalized", "roadClass", geom, "lengthM", "syncedAt"
    )
    SELECT 'w' || l.osm_id,
           ${context.countryId},
           l.name,
           lower(immutable_unaccent(l.name)),
           l.highway,
           ST_Multi(l.way),
           ST_Length(l.way::geography),
           ${context.runStartedAt}
      FROM osm_staging.planet_osm_line l
      LEFT JOIN countries c ON c.id = ${context.countryId}
     WHERE l.osm_id > 0
       AND l.name IS NOT NULL
       AND btrim(l.name) <> ''
       AND l.highway = ANY(${STREET_CLASSES})
       AND GeometryType(l.way) IN ('LINESTRING', 'MULTILINESTRING')
       AND (c.boundary IS NULL OR ST_Intersects(c.boundary, l.way))
    ON CONFLICT (id) DO UPDATE SET
      "countryId" = EXCLUDED."countryId",
      name = EXCLUDED.name,
      "nameNormalized" = EXCLUDED."nameNormalized",
      "roadClass" = EXCLUDED."roadClass",
      geom = EXCLUDED.geom,
      "lengthM" = EXCLUDED."lengthM",
      "syncedAt" = EXCLUDED."syncedAt"
    RETURNING (xmax = 0) AS inserted
  `;

  const created = written.filter((row) => row.inserted).length;
  outcome.processed += written.length;
  outcome.created += created;
  outcome.updated += written.length - created;

  outcome.deleted += await prisma.$executeRaw`
    DELETE FROM streets
     WHERE "countryId" = ${context.countryId}
       AND "syncedAt" < ${context.runStartedAt}
  `;

  outcome.detail = `${outcome.created} created, ${outcome.updated} updated, ${outcome.deleted} deleted`;
}
