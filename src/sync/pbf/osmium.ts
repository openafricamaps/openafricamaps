import { spawn } from 'child_process';
import { join } from 'path';
import { OSM_CACHE_DIR } from './extract';

/** Image construite depuis `docker/osmium.Dockerfile`. */
export const OSMIUM_IMAGE = 'openafricamaps-osmium';

/**
 * Exécute osmium dans le conteneur, sur le répertoire de cache monté.
 *
 * Les chemins passés à osmium sont ceux VUS DEPUIS LE CONTENEUR (`/data/…`),
 * jamais ceux de l'hôte : les confondre produit un « No such file » dont la
 * cause est invisible depuis la sortie.
 */
export function runOsmium(
  args: string[],
  cacheDir = OSM_CACHE_DIR,
): Promise<void> {
  // Chemin absolu de l'hôte, en séparateurs POSIX — Docker refuse les
  // antislashs de Windows.
  const hostPath = join(process.cwd(), cacheDir).replace(/\\/g, '/');

  return new Promise((resolve, reject) => {
    const child = spawn(
      'docker',
      ['run', '--rm', '-v', `${hostPath}:/data`, OSMIUM_IMAGE, ...args],
      {
        // `MSYS_NO_PATHCONV` empêche Git Bash de réécrire « /data » en chemin
        // Windows avant que Docker ne le voie.
        env: { ...process.env, MSYS_NO_PATHCONV: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) =>
      reject(
        new Error(
          `Docker introuvable ou inutilisable (${error.message}). ` +
            `Construisez l'image : docker build -f docker/osmium.Dockerfile -t ${OSMIUM_IMAGE} .`,
        ),
      ),
    );

    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(new Error(`osmium a échoué (code ${code}) : ${stderr.trim()}`));
    });
  });
}
