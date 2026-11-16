import { join } from 'path';
import { OSM_CACHE_DIR } from './extract';
import { runOsmium } from './osmium';

/**
 * Filtre un extrait sur des étiquettes, puis exporte en GeoJSON par lignes.
 *
 * DEUX ÉTAPES ET NON UNE : le filtrage réduit 173 Mo à 3,7 Mo, et l'export ne
 * travaille alors que sur ce qui nous intéresse. Exporter d'abord produirait un
 * fichier de plusieurs gigaoctets, dont on jetterait 98 %.
 *
 * `geojsonseq` — une ligne par objet — et non un `FeatureCollection` : un
 * tableau JSON de dix mille objets doit être chargé en entier avant d'être lu,
 * alors qu'un flux de lignes se traite objet par objet, à mémoire constante.
 */
export async function filterAndExport(params: {
  extractPath: string;
  /** Filtres osmium, ex. `w/highway=motorway,trunk`. */
  filters: string[];
  /** Nom de base des fichiers produits, sans extension. */
  outputName: string;
  cacheDir?: string;
  onProgress?: (message: string) => void;
}): Promise<string> {
  const cacheDir = params.cacheDir ?? OSM_CACHE_DIR;
  const source = params.extractPath.split(/[\\/]/).pop()!;
  const filtered = `${params.outputName}.osm.pbf`;
  const exported = `${params.outputName}.geojsonseq`;

  params.onProgress?.('Filtrage de l’extrait…');
  await runOsmium(
    [
      'tags-filter',
      `/data/${source}`,
      ...params.filters,
      '-o',
      `/data/${filtered}`,
      '--overwrite',
    ],
    cacheDir,
  );

  params.onProgress?.('Résolution des géométries…');
  await runOsmium(
    [
      'export',
      `/data/${filtered}`,
      '-f',
      'geojsonseq',
      // L'IDENTIFIANT OSM, sans quoi il faudrait dériver une clé de la
      // géométrie — instable dès qu'un objet bouge d'un mètre, donc dupliqué
      // au passage suivant. `n472015329` : type puis identifiant.
      '-u',
      'type_id',
      '-o',
      `/data/${exported}`,
      '--overwrite',
    ],
    cacheDir,
  );

  return join(cacheDir, exported);
}
