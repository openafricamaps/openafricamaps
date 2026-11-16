import { spawn } from 'child_process';
import { OSMIUM_IMAGE } from '../../sync/pbf/osmium';

/** Image officielle `osm2pgsql`, used to load the OSM extract into osm_staging. */
export const OSM2PGSQL_IMAGE = 'iboates/osm2pgsql:latest';

/**
 * Docker et une image donnée sont-ils utilisables ici ?
 *
 * ON VÉRIFIE L'IMAGE, pas seulement Docker : un Docker installé sans image
 * construite échouerait au milieu de l'import, après le téléchargement de
 * 173 Mo — le pire moment pour découvrir un prérequis manquant.
 *
 * MÉMORISÉ PAR IMAGE pour tout le processus : sonder Docker à chaque jeu de
 * données ajouterait un lancement de processus par groupe, pour une réponse
 * qui ne change pas d'une minute à l'autre.
 */
const cache = new Map<string, Promise<boolean>>();

export function dockerImageAvailableFor(image: string): Promise<boolean> {
  let cached = cache.get(image);
  if (!cached) {
    cached = new Promise<boolean>((resolve) => {
      const child = spawn('docker', ['image', 'inspect', image], {
        stdio: 'ignore',
        // Empêche Git Bash de réécrire les arguments avant que Docker ne les voie.
        env: { ...process.env, MSYS_NO_PATHCONV: '1' },
      });
      child.on('error', () => resolve(false));
      child.on('close', (code) => resolve(code === 0));
    });
    cache.set(image, cached);
  }
  return cached;
}

export function dockerImageAvailable(): Promise<boolean> {
  return dockerImageAvailableFor(OSMIUM_IMAGE);
}

/** Message d'aide, quand le prérequis manque. */
export const DOCKER_SETUP_HINT =
  `L'import hors ligne exige Docker et l'image « ${OSMIUM_IMAGE} ». ` +
  `Construisez-la : docker build -f docker/osmium.Dockerfile -t ${OSMIUM_IMAGE} .`;

/** Message d'aide pour le moteur eau/verdure (osm2pgsql). */
export const OSM2PGSQL_SETUP_HINT =
  `L'import eau/verdure exige Docker et l'image « ${OSM2PGSQL_IMAGE} ». ` +
  `Récupérez-la : docker pull ${OSM2PGSQL_IMAGE}`;
