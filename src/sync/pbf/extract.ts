import { createWriteStream } from 'fs';
import { mkdir, rename, stat } from 'fs/promises';
import { join } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { extractUrls } from './extract-url';
import { freshCacheEntry } from './extract-cache';

/**
 * Chaîne d'import d'un extrait `.osm.pbf`.
 *
 * POURQUOI CE CHEMIN EXISTE, ALORS QU'OVERPASS MARCHE DÉJÀ
 *
 * Overpass est fait pour l'échelle d'une ville. Sur un pays, la requête
 * n'échoue pas « parfois » : elle échoue toujours, en 429 ou en 504, après
 * avoir consommé le quota partagé de l'adresse IP pour un quart d'heure.
 *
 * Mesuré sur le Mali, avec cette chaîne :
 *
 *     téléchargement de l'extrait      173 Mo
 *     osmium tags-filter                32 s   → 3,7 Mo
 *     osmium export (géométries)         2 s   → 10 288 routes
 *
 * Trente-cinq secondes pour tout le réseau principal d'un pays, contre une
 * ville qu'Overpass refuse actuellement de servir.
 *
 * POURQUOI OSMIUM ET NON DU JAVASCRIPT
 * Reconstruire la géométrie d'une route exige de résoudre ses références de
 * nœuds, donc de tenir en mémoire une table « identifiant → coordonnées » pour
 * tout l'extrait. Le Mali compte environ dix millions de nœuds : en JavaScript,
 * cela se compte en gigaoctets. `osmium` le fait en C++ avec un index disque,
 * et sort du GeoJSON aux géométries DÉJÀ résolues.
 *
 * La division du travail est nette : le C++ porte le calcul lourd, TypeScript
 * garde la logique métier — vocabulaire normalisé, règle de conflit,
 * provenance — partagée avec tous les autres imports.
 *
 * ⚠️ DÉPENDANCE À DOCKER. `osmium` est un binaire natif, absent de npm. Il est
 * fourni par `docker/osmium.Dockerfile`. C'est aussi la raison pour laquelle ce
 * chemin ne fonctionne pas sur un hébergement `runtime: node` : voir
 * `render.yaml`.
 */

/** Répertoire de travail, ignoré par git. */
export const OSM_CACHE_DIR = '.osm-cache';

/**
 * Télécharge l'extrait d'un pays, ou réutilise celui du cache s'il est frais.
 *
 * Le fichier est écrit sous un nom TEMPORAIRE puis renommé : un téléchargement
 * interrompu laisserait sinon un fichier tronqué que la prochaine exécution
 * prendrait pour valide, et osmium échouerait sur une erreur incompréhensible.
 */
export async function ensureExtract(
  countryCode: string,
  cacheDir = OSM_CACHE_DIR,
  onProgress?: (message: string) => void,
): Promise<string> {
  await mkdir(cacheDir, { recursive: true });

  const fileName = `${countryCode.toLowerCase()}-latest.osm.pbf`;
  const target = join(cacheDir, fileName);

  const cached = await freshCacheEntry(target, onProgress);
  if (cached) return cached;

  // Geofabrik d'abord, puis le miroir : une panne de l'un ne bloque pas l'import.
  const failures: string[] = [];
  const temporary = `${target}.part`;
  let downloaded = false;
  for (const url of extractUrls(countryCode)) {
    onProgress?.(`Téléchargement de ${url}…`);
    try {
      const response = await fetch(url);
      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }
      await pipeline(
        Readable.fromWeb(
          response.body as Parameters<typeof Readable.fromWeb>[0],
        ),
        createWriteStream(temporary),
      );
      downloaded = true;
      break;
    } catch (error) {
      const reason =
        error instanceof Error && error.cause instanceof Error
          ? `${error.message} (${error.cause.message})`
          : String(error instanceof Error ? error.message : error);
      failures.push(`${url} : ${reason}`);
      onProgress?.(`Échec — ${reason}. Source suivante…`);
    }
  }
  if (!downloaded) {
    throw new Error(`Téléchargement impossible : ${failures.join(' · ')}`);
  }

  await rename(temporary, target);

  const info = await stat(target);
  onProgress?.(`Extrait téléchargé : ${(info.size / 1e6).toFixed(0)} Mo.`);
  return target;
}
