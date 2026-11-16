import { spawn } from 'child_process';

/** Docker network of `docker-compose.yml` (`name: openafricamaps`). */
export const DOCKER_NETWORK =
  process.env.OAM_DOCKER_NETWORK?.trim() || 'openafricamaps_default';

/** Hôte et port INTERNES au réseau Docker — jamais le port publié sur l'hôte. */
export const DB_INTERNAL_HOST =
  process.env.OAM_DOCKER_DB_HOST?.trim() || 'postgres';
export const DB_INTERNAL_PORT = '5432';

interface DbCredentials {
  user: string;
  password: string;
  database: string;
}

/** Extrait utilisateur/mot de passe/base de `DATABASE_URL` — l'hôte/port publiés ne servent pas ici. */
export function credentialsFromDatabaseUrl(): DbCredentials {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error(
      'DATABASE_URL absente — impossible de configurer osm2pgsql.',
    );
  }
  const url = new URL(raw);
  return {
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
  };
}

export function runDocker(
  args: string[],
  onProgress?: (message: string) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, {
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      const line = chunk.toString().trim();
      if (line) onProgress?.(line);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) =>
      reject(
        new Error(`Docker introuvable ou inutilisable (${error.message}).`),
      ),
    );
    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(
        new Error(
          `osm2pgsql a échoué (code ${code}) : ${stderr.trim().slice(-2000)}`,
        ),
      );
    });
  });
}
