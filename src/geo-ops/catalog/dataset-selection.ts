import { BadRequestException } from '@nestjs/common';
import { DATASET_BY_KEY, defaultDatasetKeys } from './dataset-catalog';

/**
 * Valide la sélection de jeux de données.
 *
 * Une clé inconnue est REFUSÉE plutôt qu'ignorée : un import silencieusement
 * amputé de la moitié de ce qui était demandé est bien pire qu'une erreur.
 */
export function validateDatasetSelection(
  datasets: string[] | undefined,
): string[] {
  if (!datasets || datasets.length === 0) return defaultDatasetKeys();

  const unknown = datasets.filter((key) => !DATASET_BY_KEY.has(key));
  if (unknown.length > 0) {
    throw new BadRequestException(
      `Jeux de données inconnus : ${unknown.join(', ')}.`,
    );
  }
  return datasets;
}
