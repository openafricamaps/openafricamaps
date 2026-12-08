import { spawn } from 'child_process';
import { join } from 'path';
import { dataDir } from './data-dir';

/**
 * Runs the native OSM tools (osmium, osm2pgsql, OSRM, Planetiler, pmtiles)
 * the importer needs.
 *
 * Two modes, chosen by `OAM_TOOLS`:
 *
 * - `local`: the binaries are on the PATH. This is the worker image
 *   (`docker/worker.Dockerfile`), so production never needs the Docker socket.
 * - `docker` (default): each tool runs in its own container, with the data
 *   directory mounted at /data. Convenient for development on a machine
 *   without the tools installed.
 *
 * Callers describe WHAT to run with paths relative to the data directory;
 * this module decides HOW, so no caller knows which mode is active.
 */

export type ToolName =
  | 'osmium'
  | 'osm2pgsql'
  | 'osrm-extract'
  | 'osrm-partition'
  | 'osrm-customize'
  | 'planetiler'
  | 'pmtiles';

export type ToolMode = 'local' | 'docker';

/** Images used in `docker` mode. OSRM is pinned: data must be built and served by the same version. */
export const TOOL_IMAGES: Record<ToolName, string> = {
  osmium: process.env.OAM_OSMIUM_IMAGE?.trim() || 'openafricamaps-osmium',
  osm2pgsql:
    process.env.OAM_OSM2PGSQL_IMAGE?.trim() ||
    'iboates/osm2pgsql:2.3.1@sha256:817f06fb14f5a2cf1ddc111be68ee91b79275d5dec85e3523d98e8cb21b23aa8',
  'osrm-extract': osrmImage(),
  'osrm-partition': osrmImage(),
  'osrm-customize': osrmImage(),
  planetiler:
    process.env.OAM_PLANETILER_IMAGE?.trim() ||
    'ghcr.io/onthegomap/planetiler:0.10.2',
  // Same version as the worker image (docker/worker.Dockerfile).
  pmtiles:
    process.env.OAM_PMTILES_IMAGE?.trim() ||
    'protomaps/go-pmtiles:v1.31.2@sha256:06574f01f55a78f78f887bc7ebf729a5c093c0d6e17d9876300cfcb0758b59d3',
};

/** Tools whose image has the tool itself as entrypoint (no executable name). */
const ENTRYPOINT_IMAGES: ReadonlySet<ToolName> = new Set([
  'osmium',
  'planetiler',
  'pmtiles',
]);

/** Java heap for Planetiler (OAM_PLANETILER_MEMORY, default 2g). */
function javaOptions(env: NodeJS.ProcessEnv): string {
  return `-Xmx${env.OAM_PLANETILER_MEMORY?.trim() || '2g'}`;
}

function osrmImage(): string {
  return (
    process.env.OAM_OSRM_IMAGE?.trim() ||
    'ghcr.io/project-osrm/osrm-backend@sha256:8a1b1bc938412f15f9b5b32d794c4ec6bf4a85dfbbabfa0a014b70b187edb53b'
  );
}

export interface DatabaseTarget {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}

/** How a tool sees paths and the database, depending on the mode. */
export interface ToolContext {
  /** Path of a file inside the data directory, e.g. data('extracts/ml.osm.pbf'). */
  data: (relativePath: string) => string;
  /** Path of an OSRM Lua profile, e.g. profile('moto'). */
  profile: (name: string) => string;
  db: DatabaseTarget;
}

export interface ToolCommand {
  tool: ToolName;
  args: (context: ToolContext) => string[];
  /** The tool connects to PostgreSQL (osm2pgsql). */
  usesDatabase?: boolean;
  /** OSRM profiles the tool reads (mounted in docker mode). */
  profiles?: string[];
  /** Optional environment variables forwarded to the tool process/container. */
  env?: Record<string, string>;
}

export interface ToolInvocation {
  executable: string;
  args: string[];
  env: Record<string, string>;
}

export function toolMode(): ToolMode {
  return process.env.OAM_TOOLS?.trim().toLowerCase() === 'local'
    ? 'local'
    : 'docker';
}

/** Directory of the OSRM Lua profiles in the repository (docker mode). */
function repoProfilesDir(): string {
  return join(process.cwd(), 'docker', 'osrm').replace(/\\/g, '/');
}

/** Pure: the process to spawn for a command. Exported for tests. */
export function buildInvocation(
  command: ToolCommand,
  mode: ToolMode,
  env: NodeJS.ProcessEnv = process.env,
): ToolInvocation {
  const database = databaseFromUrl(env.DATABASE_URL);

  if (mode === 'local') {
    const root = dataDir().replace(/\\/g, '/');
    const profilesDir = env.OAM_OSRM_PROFILES_DIR?.trim() || '/opt';
    const context: ToolContext = {
      data: (path) => `${root}/${path}`,
      profile: (name) => `${profilesDir}/${name}.lua`,
      db: database,
    };
    return {
      executable: command.tool,
      args: command.args(context),
      env: {
        ...(command.env ?? {}),
        ...(command.usesDatabase ? { PGPASSWORD: database.password } : {}),
        ...(command.tool === 'planetiler'
          ? { JAVA_TOOL_OPTIONS: javaOptions(env) }
          : {}),
      },
    };
  }

  // docker mode: data at /data; the database is reached by its service name
  // on the compose network, never through the port published on the host.
  const context: ToolContext = {
    data: (path) => `/data/${path}`,
    profile: (name) => `/opt/${name}.lua`,
    db: {
      ...database,
      host: env.OAM_DOCKER_DB_HOST?.trim() || 'postgres',
      port: '5432',
    },
  };
  const args = ['run', '--rm', '-v', `${dataDir().replace(/\\/g, '/')}:/data`];
  for (const profile of command.profiles ?? []) {
    args.push(
      '-v',
      `${repoProfilesDir()}/${profile}.lua:/opt/${profile}.lua:ro`,
    );
  }
  const dockerEnv: Record<string, string> = {};
  if (command.usesDatabase) {
    args.push(
      '--network',
      env.OAM_DOCKER_NETWORK?.trim() || 'openafricamaps_default',
      '-e',
      'PGPASSWORD',
    );
    dockerEnv.PGPASSWORD = database.password;
  }
  if (command.tool === 'planetiler') {
    args.push('-e', `JAVA_TOOL_OPTIONS=${javaOptions(env)}`);
  }
  for (const [key, val] of Object.entries(command.env ?? {})) {
    args.push('-e', `${key}=${val}`);
  }
  args.push(TOOL_IMAGES[command.tool]);
  if (!ENTRYPOINT_IMAGES.has(command.tool)) args.push(command.tool);
  args.push(...command.args(context));

  return { executable: 'docker', args, env: dockerEnv };
}

/**
 * Runs a tool to completion. Output lines are passed to `onOutput`; a non-zero
 * exit rejects with the end of stderr, which is where tools explain failures.
 */
export function runTool(
  command: ToolCommand,
  onOutput?: (line: string) => void,
): Promise<void> {
  const invocation = buildInvocation(command, toolMode());
  return new Promise((resolve, reject) => {
    const child = spawn(invocation.executable, invocation.args, {
      // MSYS_NO_PATHCONV stops Git Bash from rewriting /data paths on Windows.
      env: { ...process.env, ...invocation.env, MSYS_NO_PATHCONV: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrTail = '';
    const forward = (chunk: Buffer) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) onOutput?.(line.trim());
      }
    };
    child.stdout.on('data', forward);
    child.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-4000);
      forward(chunk);
    });

    child.on('error', (error) =>
      reject(
        new Error(
          `${invocation.executable} could not be started (${error.message}). ` +
            (toolMode() === 'docker'
              ? 'Is Docker running? Set OAM_TOOLS=local to use installed binaries.'
              : `Is ${command.tool} installed and on the PATH?`),
        ),
      ),
    );
    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(
        new Error(
          `${command.tool} failed (exit ${code}): ${stderrTail.trim().slice(-2000)}`,
        ),
      );
    });
  });
}

const AVAILABILITY_TIMEOUT_MS = 15_000;

/** Whether a tool can run here: binary on the PATH, or image present locally. */
export function toolAvailable(tool: ToolName): Promise<boolean> {
  const [executable, args]: [string, string[]] =
    toolMode() === 'docker'
      ? ['docker', ['image', 'inspect', TOOL_IMAGES[tool]]]
      : // Planetiler has no harmless "--version": an unknown argument would
        // start a build. Only check that the launcher is on the PATH.
        tool === 'planetiler'
        ? ['sh', ['-c', 'command -v planetiler']]
        : [
            tool,
            tool === 'osm2pgsql' || tool === 'osmium'
              ? ['--version']
              : tool === 'pmtiles'
                ? ['version']
                : ['--help'],
          ];
  return new Promise((resolve) => {
    const child = spawn(executable, args, {
      stdio: 'ignore',
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    });
    // A Docker client whose daemon is not running can hang instead of failing.
    const timer = setTimeout(() => {
      child.kill();
      resolve(false);
    }, AVAILABILITY_TIMEOUT_MS);
    child.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
}

export function databaseFromUrl(raw: string | undefined): DatabaseTarget {
  if (!raw) {
    throw new Error('DATABASE_URL is not set: the import tools need it.');
  }
  const url = new URL(raw);
  return {
    host: url.hostname,
    port: url.port || '5432',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
  };
}
