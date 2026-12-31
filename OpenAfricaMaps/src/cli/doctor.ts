import { statfs } from 'fs/promises';
import { freemem, totalmem } from 'os';
import { Client } from 'pg';
import { protomapsUrls } from '../geo-ops/pipeline/protomaps-extract';
import { sslConfig } from '../prisma/pg-pool.factory';
import { remoteExtractTimestamp } from '../sync/pbf/extract';
import { configuredProvider } from '../tools/basemap-meta';
import { dataDir, ensureDataArea } from '../tools/data-dir';
import {
  dockerRunning,
  toolAvailable,
  toolMode,
  type ToolName,
} from '../tools/tool-runner';
import { applyChosen, setting } from '../settings/runtime-settings';

interface Check {
  name: string;
  ok: boolean;
  detail: string;
  /** A failed optional check is a warning, not an error. */
  optional?: boolean;
}

const GB = 1024 ** 3;

/**
 * `oam doctor`: everything an import needs, checked before a long run fails
 * halfway. Returns true when no required check failed.
 */
export async function runDoctor(): Promise<boolean> {
  const checks: Check[] = [];
  checks.push(await checkDatabase());
  let basemapProvider: 'oam' | 'protomaps' = 'protomaps';
  try {
    basemapProvider = configuredProvider();
  } catch (error) {
    checks.push({
      name: 'basemap',
      ok: false,
      detail: (error as Error).message,
    });
  }
  const basemapTool: ToolName =
    basemapProvider === 'protomaps' ? 'pmtiles' : 'planetiler';
  const tools: ToolName[] = [
    'osmium',
    'osm2pgsql',
    'osrm-extract',
    basemapTool,
  ];
  const docker = toolMode() === 'docker' && (await dockerRunning());
  const available = await Promise.all(tools.map((tool) => toolAvailable(tool)));
  tools.forEach((tool, i) => {
    checks.push({
      name: tool,
      ok: available[i] || docker,
      optional:
        tool === basemapTool && setting('OAM_TILES_AFTER_IMPORT') === 'false',
      detail: available[i]
        ? `available (${toolMode()} mode)`
        : docker
          ? 'downloaded by the first import'
          : toolMode() === 'docker'
            ? 'Docker is not running (or set OAM_TOOLS=local)'
            : 'not on the PATH',
    });
  });
  checks.push(await checkDisk());
  checks.push(checkMemory());
  checks.push(await checkGeofabrik());
  if (basemapProvider === 'protomaps') {
    checks.push(await checkProtomaps());
  }
  checks.push(await checkOsrm());

  for (const check of checks) {
    const mark = check.ok ? '✔' : check.optional ? '!' : '✖';
    console.log(`${mark} ${check.name.padEnd(14)} ${check.detail}`);
  }
  return checks.every((c) => c.ok || c.optional);
}

async function checkDatabase(): Promise<Check> {
  const url = process.env.DATABASE_URL;
  if (!url)
    return { name: 'database', ok: false, detail: 'DATABASE_URL is not set' };
  const client = new Client({
    connectionString: url,
    ssl: sslConfig(url),
  });
  try {
    await client.connect();
    const postgis = await client.query<{ v: string }>(
      'SELECT postgis_version() AS v',
    );
    const migrated = await client.query<{ n: string }>(
      `SELECT count(*) AS n FROM information_schema.tables WHERE table_name = 'countries'`,
    );
    if (migrated.rows[0].n === '0') {
      return {
        name: 'database',
        ok: false,
        detail: 'connected, but not migrated: run "pnpm prisma migrate deploy"',
      };
    }
    // The other checks follow the choices made in the administration.
    await client
      .query<{ name: string; value: string }>(
        'SELECT "name", "value" FROM "settings"',
      )
      .then(({ rows }) =>
        applyChosen(new Map(rows.map((row) => [row.name, row.value]))),
      )
      .catch(() => undefined);
    return {
      name: 'database',
      ok: true,
      detail: `PostGIS ${postgis.rows[0].v.split(' ')[0]}`,
    };
  } catch (error) {
    return { name: 'database', ok: false, detail: (error as Error).message };
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function checkDisk(): Promise<Check> {
  try {
    await ensureDataArea('extracts');
    const stats = await statfs(dataDir());
    const free = (stats.bavail * stats.bsize) / GB;
    return {
      name: 'disk',
      ok: free >= 10,
      optional: true,
      detail: `${free.toFixed(0)} GB free in ${dataDir()}${free < 10 ? ' (a medium country needs about 10 GB with routing)' : ''}`,
    };
  } catch (error) {
    return {
      name: 'disk',
      ok: false,
      detail: `${dataDir()} is not writable: ${(error as Error).message}`,
    };
  }
}

function checkMemory(): Check {
  const total = totalmem() / GB;
  return {
    name: 'memory',
    ok: total >= 8,
    optional: true,
    detail: `${total.toFixed(1)} GB total, ${(freemem() / GB).toFixed(1)} GB free${total < 8 ? ' (OSRM extraction of a large country may run out of memory)' : ''}`,
  };
}

async function checkGeofabrik(): Promise<Check> {
  const timestamp = await remoteExtractTimestamp('africa/mali');
  return {
    name: 'geofabrik',
    ok: timestamp !== null,
    detail: timestamp
      ? `reachable (Mali extract of ${timestamp.toISOString().slice(0, 10)})`
      : 'unreachable: imports cannot download extracts',
  };
}

async function checkProtomaps(): Promise<Check> {
  const { builds } = protomapsUrls();
  try {
    const res = await fetch(builds, { signal: AbortSignal.timeout(5000) });
    return {
      name: 'protomaps',
      ok: res.ok,
      optional: true,
      detail: res.ok
        ? `reachable (${builds})`
        : `${builds} answered HTTP ${res.status}`,
    };
  } catch {
    return {
      name: 'protomaps',
      ok: false,
      optional: true,
      detail: `${builds} unreachable (existing basemap stays in service; initial build falls back to oam)`,
    };
  }
}

async function checkOsrm(): Promise<Check> {
  const url = (process.env.OSRM_BASE_URL || 'http://localhost:5001')
    .split(',')[0]
    .trim();
  try {
    await fetch(`${url}/nearest/v1/driving/0,0`, {
      signal: AbortSignal.timeout(3000),
    });
    return { name: 'osrm', ok: true, detail: `answering at ${url}` };
  } catch {
    return {
      name: 'osrm',
      ok: false,
      optional: true,
      detail: `no answer at ${url} (normal before the first routing build)`,
    };
  }
}
