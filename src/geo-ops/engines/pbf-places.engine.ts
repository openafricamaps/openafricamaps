import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ensureExtract } from '../../sync/pbf/extract';
import { filterAndExport } from '../../sync/pbf/osmium-export';
import { dockerImageAvailable } from './docker-availability';
import {
  emptyOutcome,
  type CountryImportEngine,
  type ImportContext,
  type ImportOutcome,
} from './import-engine.types';
import type { DatasetItem } from '../catalog/dataset.types';
import { writePlaceFeatures } from './places/place-features.import';

/**
 * Import des lieux depuis un extrait `.osm.pbf`, hors ligne.
 *
 * MÊME SOURCE QUE LES ROUTES, MÊME EXTRAIT NATIONAL. Un seul fichier téléchargé
 * sert les deux : le filtre change, pas la chaîne.
 *
 * CE QU'IL ÉCRIT ET CE QU'IL PRÉSERVE — c'est ici que la règle `human-wins`
 * s'applique vraiment. Un lieu corrigé par un agent de terrain garde ses champs
 * corrigés ; les autres suivent OSM. L'écriture est déléguée à
 * `src/sync/places/`, seul endroit du dépôt qui écrit un lieu OSM.
 *
 * ⚠️ Exige Docker et l'image osmium. `isAvailable()` le vérifie AVANT de
 * télécharger 173 Mo : découvrir un prérequis manquant au milieu d'un import
 * est le pire moment.
 */

@Injectable()
export class PbfPlacesEngine implements CountryImportEngine {
  readonly name = 'pbf-places';
  private readonly logger = new Logger(PbfPlacesEngine.name);

  constructor(private readonly prisma: PrismaService) {}

  supports(datasetKey: string): boolean {
    return datasetKey.startsWith('places.');
  }

  isAvailable(): Promise<boolean> {
    return dockerImageAvailable();
  }

  async run(
    context: ImportContext,
    datasets: DatasetItem[],
  ): Promise<ImportOutcome> {
    const outcome = emptyOutcome();
    if (datasets.length === 0) return outcome;

    // Les sélecteurs viennent du catalogue et sont traduits en filtres osmium.
    // `nwr/` couvre les trois formes : un hôpital peut être un point, un
    // contour de bâtiment ou une relation, et n'en retenir qu'une ferait
    // disparaître la majorité d'entre eux.
    const filters = [...new Set(datasets.flatMap((d) => d.osmSelectors))].map(
      (selector) => `nwr/${selector}`,
    );

    await context.log(
      `Import hors ligne des lieux — ${filters.length} sélecteur(s).`,
    );

    const extractPath = await ensureExtract(
      context.countryCode,
      undefined,
      (message) => void context.log(message),
    );

    const geojsonPath = await filterAndExport({
      extractPath,
      filters,
      outputName: `${context.countryCode.toLowerCase()}-places`,
      onProgress: (message) => void context.log(message),
    });

    await writePlaceFeatures(this.prisma, this.logger, {
      context,
      geojsonPath,
      outcome,
    });

    outcome.detail = `${outcome.created} created, ${outcome.updated} updated, ${outcome.deleted} deleted`;
    return outcome;
  }
}
