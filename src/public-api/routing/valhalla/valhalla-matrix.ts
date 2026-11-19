import type { MatrixRequest, MatrixResult } from '../routing-operations.types';
import { postValhalla, valhallaCostingForMode } from './valhalla.config';

interface ValhallaMatrixCell {
  time: number | null;
  distance: number | null; // kilometers
}

interface ValhallaMatrixResponse {
  sources_to_targets: ValhallaMatrixCell[][];
}

export async function valhallaMatrix(
  request: MatrixRequest,
): Promise<MatrixResult> {
  const data = await postValhalla<ValhallaMatrixResponse>(
    '/sources_to_targets',
    {
      sources: request.origins.map((p) => ({
        lat: p.latitude,
        lon: p.longitude,
      })),
      targets: request.destinations.map((p) => ({
        lat: p.latitude,
        lon: p.longitude,
      })),
      costing: valhallaCostingForMode(request.mode),
      units: 'kilometers',
    },
  );

  const durations = data.sources_to_targets.map((row) =>
    row.map((cell) =>
      typeof cell.time === 'number' ? Math.round(cell.time * 10) / 10 : null,
    ),
  );
  const distances = data.sources_to_targets.map((row) =>
    row.map((cell) =>
      typeof cell.distance === 'number'
        ? Math.round(cell.distance * 1000)
        : null,
    ),
  );

  return { durations, distances, engine: 'valhalla' };
}
