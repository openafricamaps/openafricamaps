import { access, chmod, copyFile, link, mkdir, readdir, rm } from 'fs/promises';
import { join } from 'path';
import { ensureExtract, type ExtractInfo } from '../../sync/pbf/extract';
import {
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';
import { runTool, toolAvailable } from '../../tools/tool-runner';
import {
  newVersion,
  publishVersion,
  pruneVersions,
} from '../../tools/versioned-dir';
import { africanCountry } from '../catalog/africa-countries';
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { runStep, type PipelineDeps } from './pipeline.deps';

/**
 * REBUILD_ROUTING: builds OSRM MLD datasets per enabled profile across all
 * imported countries, supports `data/osrm/traffic-overrides.csv` via
 * `--segment-speed-file` during `osrm-customize`, and passes
 * `OAM_LEFT_HAND_DRIVING=true` when every imported country drives on the left.
 */
export async function runRoutingRebuild(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const log = (message: string) => deps.logs.log(jobId, message, 'info');
  const profiles = enabledProfiles();
  const version = newVersion();

  for (const tool of ['osmium', 'osrm-extract'] as const) {
    if (!(await toolAvailable(tool))) {
      throw new Error(`${tool} is not available (see OAM_TOOLS).`);
    }
  }

  const countries = await deps.prisma.country.findMany({
    where: { status: { not: 'DISABLED' }, lastImportedAt: { not: null } },
    select: { code: true, osmRegion: true },
    orderBy: { code: 'asc' },
  });
  if (countries.length === 0) {
    throw new Error('No imported country: import one first.');
  }

  const regions = [
    ...new Set(
      countries.map(
        (c) => c.osmRegion?.trim() || africanCountry(c.code)?.geofabrik || '',
      ),
    ),
  ].filter(Boolean);
  const leftHandDriving = countries.every(
    (c) => africanCountry(c.code)?.driveSide === 'left',
  );

  let mergedRelativePath = '';
  let cleanupMerged = () => Promise.resolve();

  await runStep(deps, jobId, 'merge', async () => {
    const extracts: ExtractInfo[] = [];
    for (const region of regions) {
      extracts.push(await ensureExtract(region, (m) => void log(m)));
    }
    if (extracts.length === 1) {
      mergedRelativePath = extracts[0].relativePath;
    } else {
      await ensureDataArea('tmp');
      const fileName = 'routing-merged.osm.pbf';
      mergedRelativePath = relativeDataPath('tmp', fileName);
      await runTool(
        {
          tool: 'osmium',
          args: ({ data }) => [
            'merge',
            ...extracts.map((e) => data(e.relativePath)),
            '-o',
            data(mergedRelativePath),
            '--overwrite',
          ],
        },
        (line) => void log(line),
      );
      cleanupMerged = () => rm(dataPath('tmp', fileName), { force: true });
    }
    return regions.join(', ');
  });

  const base = (profile: OsrmProfile) =>
    relativeDataPath('osrm', profile, version, `${profile}.osrm`);

  await runStep(deps, jobId, 'extract', async () => {
    for (const profile of profiles) {
      await log(`osrm-extract (${profile})…`);
      const pbf = await stageInput(mergedRelativePath, profile, version);
      await runTool(
        {
          tool: 'osrm-extract',
          profiles: [profile],
          env: leftHandDriving ? { OAM_LEFT_HAND_DRIVING: 'true' } : undefined,
          args: ({ data, profile: lua }) => ['-p', lua(profile), data(pbf)],
        },
        (line) => void log(line),
      );
      await rm(dataPath('osrm', profile, version, `${profile}.osm.pbf`), {
        force: true,
      });
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'partition', async () => {
    for (const profile of profiles) {
      await runTool(
        {
          tool: 'osrm-partition',
          args: ({ data }) => [data(base(profile))],
        },
        (line) => void log(line),
      );
    }
    return profiles.join(', ');
  });

  const hasSpeedOverrides = await fileExists(
    dataPath('osrm', 'traffic-overrides.csv'),
  );

  await runStep(deps, jobId, 'customize', async () => {
    for (const profile of profiles) {
      await runTool(
        {
          tool: 'osrm-customize',
          args: ({ data }) => [
            data(base(profile)),
            ...(hasSpeedOverrides
              ? [
                  '--segment-speed-file',
                  data(relativeDataPath('osrm', 'traffic-overrides.csv')),
                ]
              : []),
          ],
        },
        (line) => void log(line),
      );
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'switch', async () => {
    for (const profile of profiles) {
      const root = profileRoot(profile);
      await makeReadable(dataPath('osrm', profile, version));
      await publishVersion(root, version);
      const pruned = await pruneVersions(root);
      if (pruned.length > 0) {
        await log(`${profile}: removed old version(s) ${pruned.join(', ')}`);
      }
    }
    await cleanupMerged();
    return `version ${version}`;
  });
}

/**
 * `osrm-extract` creates some artefacts (notably `*.osrm.fileIndex`) with mode
 * `0700`. Ensure every generated file is world-readable (`0644`) so `osrm-routed`
 * can `mmap` them even under restricted capabilities or a different UID.
 */
async function makeReadable(dir: string): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        chmod(join(dir, entry.name), 0o644).catch(() => undefined),
      ),
  );
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function stageInput(
  input: string,
  profile: OsrmProfile,
  version: string,
): Promise<string> {
  await mkdir(dataPath('osrm', profile, version), { recursive: true });
  const [area, ...rest] = input.split('/');
  const source = dataPath(area as Parameters<typeof dataPath>[0], ...rest);
  const target = dataPath('osrm', profile, version, `${profile}.osm.pbf`);
  await rm(target, { force: true });
  try {
    await link(source, target);
  } catch {
    await copyFile(source, target);
  }
  return relativeDataPath('osrm', profile, version, `${profile}.osm.pbf`);
}
