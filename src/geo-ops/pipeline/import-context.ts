import { DATASET_BY_KEY } from '../catalog/dataset-catalog';
import type { DatasetItem } from '../catalog/dataset.types';
import type {
  ImportBounds,
  ImportContext,
} from '../engines/import-engine.types';
import { regionOf } from '../../sync/pbf/extract';
import type { PipelineDeps } from './pipeline.deps';

export function resolveDatasets(keys: string[]): DatasetItem[] {
  return keys
    .map((key) => DATASET_BY_KEY.get(key))
    .filter((item): item is DatasetItem => item !== undefined);
}

export async function buildContext(
  deps: PipelineDeps,
  jobId: string,
  countryId: string,
  datasetKeys: string[],
): Promise<ImportContext> {
  const country = await deps.prisma.country.findUniqueOrThrow({
    where: { id: countryId },
    select: { id: true, code: true, osmRegion: true },
  });

  return {
    countryId: country.id,
    countryCode: country.code,
    osmRegion: country.osmRegion,
    region: regionOf(country),
    bounds: await boundsOf(deps, countryId),
    datasets: resolveDatasets(datasetKeys),
    runStartedAt: new Date(),
    log: (message, level) => deps.logs.log(jobId, message, level),
  };
}

/**
 * Emprise du pays, lue depuis sa colonne `bbox`.
 *
 * ÉCHOUE EXPLICITEMENT si elle est absente — ÉCHOUAIT EN SILENCE avant le
 * 2026-09-15 (voir `AUDIT-MULTI-PAYS.md`, §D/§7) : un repli sur l'emprise du
 * Grand Bamako filtrait alors l'extrait OSM d'un TOUT AUTRE pays avec les
 * coordonnées de Bamako, produisant un import vide ou faux sans le dire, et
 * exposant la détection des disparus à signaler de vraies routes
 * étrangères. Un pays sans bbox doit d'abord recevoir ses limites
 * (`pnpm import:territory -- --country=<ISO> --only=boundaries`) — jamais
 * une valeur inventée.
 */
export async function boundsOf(
  deps: PipelineDeps,
  countryId: string,
): Promise<ImportBounds> {
  let rows = await deps.prisma.$queryRaw<
    Array<{ west: number; south: number; east: number; north: number }>
  >`
    SELECT ST_XMin(bbox) AS west, ST_YMin(bbox) AS south,
           ST_XMax(bbox) AS east, ST_YMax(bbox) AS north
    FROM countries
    WHERE id = ${countryId} AND bbox IS NOT NULL
    LIMIT 1
  `;

  let row = rows[0];
  if (!row) {
    deps.logger.log(
      `Pays ${countryId} sans emprise (bbox) — lancement de l’import automatique des limites administratives (COD-AB)...`,
    );
    try {
      await deps.boundaries.importBoundariesForCountry(countryId);
    } catch (err) {
      deps.logger.error(
        `Échec lors de l'import automatique des limites pour le pays ${countryId}: ${err}`,
      );
    }

    rows = await deps.prisma.$queryRaw<
      Array<{ west: number; south: number; east: number; north: number }>
    >`
      SELECT ST_XMin(bbox) AS west, ST_YMin(bbox) AS south,
             ST_XMax(bbox) AS east, ST_YMax(bbox) AS north
      FROM countries
      WHERE id = ${countryId} AND bbox IS NOT NULL
      LIMIT 1
    `;
    row = rows[0];
  }

  if (!row) {
    throw new Error(
      `Pays ${countryId} sans emprise (bbox) — impossible de déterminer ses limites administratives automatiquement.`,
    );
  }
  return {
    west: Number(row.west),
    south: Number(row.south),
    east: Number(row.east),
    north: Number(row.north),
  };
}
