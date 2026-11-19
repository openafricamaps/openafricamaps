import { access, copyFile, link, mkdir, rm } from 'fs/promises';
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
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { buildShardGroups, routingShardMode } from '../routing/regional-shards';
import { runStep, type PipelineDeps } from './pipeline.deps';

/**
 * REBUILD_ROUTING: builds OSRM MLD datasets per enabled profile across all
 * imported countries (either as a single cross-border merge or grouped by
 * African sub-region when `OAM_ROUTING_SHARDS=regional`).
 *
 * Also supports `data/osrm/traffic-overrides.csv` via `--segment-speed-file`
 * during `osrm-customize` when fleet probe overrides have been uploaded, and
 * passes `OAM_LEFT_HAND_DRIVING=true` for left-hand driving shards.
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

  const shardMode = routingShardMode();
  const shards = buildShardGroups(countries, shardMode);
  const shardExtracts: Array<{
    name: string;
    relativePath: string;
    leftHandDriving: boolean;
    cleanup: () => Promise<void>;
  }> = [];

  await runStep(deps, jobId, 'merge', async () => {
    for (const shard of shards) {
      const extracts: ExtractInfo[] = [];
      for (const region of shard.regions) {
        extracts.push(await ensureExtract(region, (m) => void log(m)));
      }
      if (extracts.length === 1) {
        shardExtracts.push({
          name: shard.name,
          relativePath: extracts[0].relativePath,
          leftHandDriving: shard.leftHandDriving,
          cleanup: () => Promise.resolve(),
        });
      } else {
        await ensureDataArea('tmp');
        const fileName = `routing-${shard.name}-merged.osm.pbf`;
        const merged = relativeDataPath('tmp', fileName);
        await runTool(
          {
            tool: 'osmium',
            args: ({ data }) => [
              'merge',
              ...extracts.map((e) => data(e.relativePath)),
              '-o',
              data(merged),
              '--overwrite',
            ],
          },
          (line) => void log(line),
        );
        shardExtracts.push({
          name: shard.name,
          relativePath: merged,
          leftHandDriving: shard.leftHandDriving,
          cleanup: () => rm(dataPath('tmp', fileName), { force: true }),
        });
      }
    }
    return shards.map((s) => `${s.name}(${s.regions.join(',')})`).join(' ');
  });

  const base = (shardName: string, profile: OsrmProfile) =>
    shardName === 'all'
      ? relativeDataPath('osrm', profile, version, `${profile}.osrm`)
      : relativeDataPath(
          'osrm',
          shardName,
          profile,
          version,
          `${profile}.osrm`,
        );

  await runStep(deps, jobId, 'extract', async () => {
    for (const shard of shardExtracts) {
      for (const profile of profiles) {
        await log(`osrm-extract (${shard.name}/${profile})…`);
        const pbf = await stageInput(
          shard.relativePath,
          shard.name,
          profile,
          version,
        );
        await runTool(
          {
            tool: 'osrm-extract',
            profiles: [profile],
            env: shard.leftHandDriving
              ? { OAM_LEFT_HAND_DRIVING: 'true' }
              : undefined,
            args: ({ data, profile: lua }) => ['-p', lua(profile), data(pbf)],
          },
          (line) => void log(line),
        );
        const rmPath =
          shard.name === 'all'
            ? dataPath('osrm', profile, version, `${profile}.osm.pbf`)
            : dataPath(
                'osrm',
                shard.name,
                profile,
                version,
                `${profile}.osm.pbf`,
              );
        await rm(rmPath, { force: true });
      }
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'partition', async () => {
    for (const shard of shardExtracts) {
      for (const profile of profiles) {
        await runTool(
          {
            tool: 'osrm-partition',
            args: ({ data }) => [data(base(shard.name, profile))],
          },
          (line) => void log(line),
        );
      }
    }
    return profiles.join(', ');
  });

  const hasSpeedOverrides = await fileExists(
    dataPath('osrm', 'traffic-overrides.csv'),
  );

  await runStep(deps, jobId, 'customize', async () => {
    for (const shard of shardExtracts) {
      for (const profile of profiles) {
        await runTool(
          {
            tool: 'osrm-customize',
            args: ({ data }) => [
              data(base(shard.name, profile)),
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
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'switch', async () => {
    for (const shard of shardExtracts) {
      for (const profile of profiles) {
        const root = profileRoot(profile, shard.name);
        await publishVersion(root, version);
        const pruned = await pruneVersions(root);
        if (pruned.length > 0) {
          await log(
            `${shard.name}/${profile}: removed old version(s) ${pruned.join(', ')}`,
          );
        }
      }
      await shard.cleanup();
    }
    return `version ${version}`;
  });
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
  shardName: string,
  profile: OsrmProfile,
  version: string,
): Promise<string> {
  const dirParts =
    shardName === 'all' ? [profile, version] : [shardName, profile, version];
  await mkdir(dataPath('osrm', ...dirParts), { recursive: true });
  const [area, ...rest] = input.split('/');
  const source = dataPath(area as Parameters<typeof dataPath>[0], ...rest);
  const target = dataPath('osrm', ...dirParts, `${profile}.osm.pbf`);
  await rm(target, { force: true });
  try {
    await link(source, target);
  } catch {
    await copyFile(source, target);
  }
  return relativeDataPath('osrm', ...dirParts, `${profile}.osm.pbf`);
}
