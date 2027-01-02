import 'dotenv/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GeoJobStatus } from '@prisma/client';
import { AFRICAN_COUNTRIES } from '../geo-ops/catalog/africa-countries';
import { GeoCountryAdminService } from '../geo-ops/countries/geo-country-admin.service';
import {
  forgetOwnBoundaries,
  keepOwnBoundaries,
} from '../geo-ops/boundaries/boundary-store';
import { findCountryOrFail } from '../geo-ops/countries/country.lookup';
import { GeoCountryQueryService } from '../geo-ops/countries/geo-country-query.service';
import { GeoJobLauncherService } from '../geo-ops/countries/geo-job-launcher.service';
import { GeoJobsService } from '../geo-ops/geo-jobs.service';
import { GeoJobExecutorService } from '../geo-ops/jobs/geo-job-executor.service';
import type { JobStep } from '../geo-ops/jobs/job-steps';
import { OverturePlacesEngine } from '../geo-ops/engines/overture-places.engine';
import { OfflinePackBuilder } from '../geo-ops/offline/offline-pack.builder';
import { UpdateCheckService } from '../geo-ops/schedule/update-check.service';
import { PrismaService } from '../prisma/prisma.service';
import { dataDir } from '../tools/data-dir';
import { WorkerModule } from '../worker.module';
import { runDoctor } from './doctor';
import { setting } from '../settings/runtime-settings';

const HELP = `OpenAfricaMaps command line

Usage: oam <command> [arguments] [options]

Setup
  doctor                         Check the database, tools, disk, memory and network
  countries                      List the 54 African countries and what is installed

Countries
  add <code...> [--schedule S]   Install countries (ISO alpha-2, e.g. ml sn)
  remove <code> --yes            Remove a country and all its data
  enable <code> | disable <code> Show or hide a country in the public API
  schedule <code> <S|default>    Update schedule: manual, daily, weekly, monthly, a
                                 cron expression, or default (OAM_UPDATE_SCHEDULE)

Data
  import <code> [--wait] [--no-follow-ups]
                                 Import (or re-import) a country; routing and
                                 basemap follow unless --no-follow-ups is set
  boundaries <code> [file...] [--reset] [--wait]
                                 Re-import the administrative areas only. With
                                 GeoJSON files (one, or one by level), yours
                                 replace ours; --reset goes back to ours
  update [code...] [--force] [--wait]
                                 Re-import countries whose OSM extract changed
  routing [--wait]               Rebuild routing for all imported countries
  tiles [--wait]                 Rebuild the basemap for all imported countries
  offline-pack <id> --bbox <w,s,e,n> [--maxzoom 14] [--name "..."] [--country XX]
                                 Extract a bounded PMTiles pack for offline use,
                                 with its SQLite search database
  import-overture <code> --file <path>
                                 Import Overture Maps Places GeoJSON/GeoJSONSeq

Jobs
  status                         Installed countries and running jobs
  jobs [--limit N]               Recent jobs
  job <id>                       Steps and log of a job

--wait runs the job in this process instead of leaving it to the worker.
`;

interface Parsed {
  command: string;
  args: string[];
  flags: Map<string, string | true>;
}

export function parseArgs(argv: string[]): Parsed {
  const [command = 'help', ...rest] = argv;
  const args: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (!token.startsWith('--')) {
      args.push(token);
      continue;
    }
    const name = token.slice(2);
    const next = rest[i + 1];
    if (next !== undefined && !next.startsWith('--') && VALUE_FLAGS.has(name)) {
      flags.set(name, next);
      i++;
    } else {
      flags.set(name, true);
    }
  }
  return { command, args, flags };
}

const VALUE_FLAGS = new Set([
  'schedule',
  'limit',
  'file',
  'bbox',
  'maxzoom',
  'name',
  'country',
]);

async function main(): Promise<void> {
  const { command, args, flags } = parseArgs(process.argv.slice(2));
  if (command === 'help' || command === '--help' || command === '-h') {
    process.stdout.write(HELP);
    return;
  }
  if (command === 'doctor') {
    process.exitCode = (await runDoctor()) ? 0 : 1;
    return;
  }
  if (command === 'countries' && !process.env.DATABASE_URL) {
    printCatalogue(new Set());
    return;
  }

  // The CLI never runs the background loops; --wait runs jobs explicitly.
  process.env.GEO_WORKER_ENABLED = 'false';
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['warn', 'error'],
  });
  try {
    await dispatch(app, command, args, flags);
  } finally {
    await app.close();
  }
}

async function dispatch(
  app: INestApplicationContext,
  command: string,
  args: string[],
  flags: Map<string, string | true>,
): Promise<void> {
  const admin = app.get(GeoCountryAdminService);
  const launcher = app.get(GeoJobLauncherService);
  const wait = flags.has('wait');

  switch (command) {
    case 'countries': {
      const installed = await app.get(PrismaService).country.findMany({
        select: { code: true },
      });
      printCatalogue(new Set(installed.map((c) => c.code)));
      return;
    }
    case 'add': {
      requireArgs(args, 1, 'oam add <code...>');
      const schedule = stringFlag(flags, 'schedule');
      for (const code of args) {
        const country = await admin.createCountry({
          code,
          updateSchedule: schedule,
        });
        console.log(
          `Added ${country.name} (${country.code}), region ${country.osmRegion}.`,
        );
      }
      console.log(`Next: oam import ${args[0].toLowerCase()}`);
      return;
    }
    case 'remove': {
      requireArgs(args, 1, 'oam remove <code> --yes');
      if (!flags.has('yes')) {
        throw new Error(
          `This deletes ${args[0].toUpperCase()} and all its data. Run again with --yes.`,
        );
      }
      const country = await admin.removeCountry(args[0]);
      console.log(`Removed ${country.name} (${country.code}).`);
      return;
    }
    case 'enable':
    case 'disable': {
      requireArgs(args, 1, `oam ${command} <code>`);
      const country = await admin.setEnabled(args[0], command === 'enable');
      console.log(`${country.name}: ${country.status}.`);
      return;
    }
    case 'schedule': {
      requireArgs(args, 2, 'oam schedule <code> <schedule|default>');
      const value = args.slice(1).join(' ');
      const country = await admin.setSchedule(
        args[0],
        value === 'default' ? null : value,
      );
      console.log(
        `${country.name}: ${country.updateSchedule ?? `default (${setting('OAM_UPDATE_SCHEDULE') || 'weekly'})`}.`,
      );
      return;
    }
    case 'import': {
      requireArgs(args, 1, 'oam import <code>');
      const job = await launcher.startImport(args[0], 'cli', {
        skipFollowUps: flags.has('no-follow-ups'),
      });
      return afterQueue(app, job.id, wait);
    }
    case 'boundaries': {
      requireArgs(args, 1, 'oam boundaries <code> [file...] [--reset]');
      const [code, ...files] = args;
      const country = await findCountryOrFail(app.get(PrismaService), code);
      if (files.length > 0) {
        const { areas } = await keepOwnBoundaries(
          country.code,
          files.map(inDataDir),
        );
        console.log(`Your areas of ${country.name}: ${countByLevel(areas)}.`);
      } else if (flags.has('reset')) {
        await forgetOwnBoundaries(country.code);
      }
      const job = await launcher.startBoundaries(country.id, 'cli');
      return afterQueue(app, job.id, wait);
    }
    case 'update': {
      const codes = args.length > 0 ? args.map((c) => c.toUpperCase()) : null;
      const outcomes = await app
        .get(UpdateCheckService)
        .checkNow(codes, flags.has('force'));
      if (outcomes.length === 0) console.log('No imported country to update.');
      for (const outcome of outcomes) {
        console.log(
          outcome.result === 'queued'
            ? `${outcome.country}: ${outcome.reason}, import queued (${outcome.jobId}).`
            : `${outcome.country}: ${outcome.result}.`,
        );
        if (outcome.result === 'queued' && wait) {
          await afterQueue(app, outcome.jobId, true);
        }
      }
      return;
    }
    case 'routing': {
      const job = await launcher.startRoutingRebuild('cli');
      return afterQueue(app, job.id, wait);
    }
    case 'tiles': {
      const job = await launcher.startTilesBuild('cli');
      return afterQueue(app, job.id, wait);
    }
    case 'import-overture': {
      requireArgs(args, 1, 'oam import-overture <code> --file <path>');
      const file = stringFlag(flags, 'file');
      if (!file) throw new Error('Missing --file <path> argument.');
      const country = await app.get(PrismaService).country.findFirst({
        where: { code: args[0].trim().toUpperCase() },
        select: { id: true, name: true, code: true },
      });
      if (!country) throw new Error(`Country ${args[0]} is not installed.`);
      const res = await app
        .get(OverturePlacesEngine)
        .importFile(country.id, file);
      console.log(
        `Overture (${country.code}): ${res.created} created, ${res.updated} updated, ${res.deduped} deduped, ${res.skipped} skipped.`,
      );
      return;
    }
    case 'offline-pack': {
      requireArgs(args, 1, 'oam offline-pack <id> --bbox <w,s,e,n>');
      const bboxRaw = stringFlag(flags, 'bbox');
      if (!bboxRaw) throw new Error('Missing --bbox <west,south,east,north>.');
      const parts = bboxRaw.split(',').map((n) => Number(n.trim()));
      if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
        throw new Error(`Invalid --bbox "${bboxRaw}". Expected 4 numbers.`);
      }
      const maxzoomRaw = stringFlag(flags, 'maxzoom');
      const meta = await app.get(OfflinePackBuilder).build({
        id: args[0],
        bbox: parts as [number, number, number, number],
        ...(maxzoomRaw ? { maxzoom: Number.parseInt(maxzoomRaw, 10) } : {}),
        name: stringFlag(flags, 'name'),
        countryCode: stringFlag(flags, 'country'),
      });
      console.log(
        `Offline pack "${meta.id}" ready (${meta.sizeBytes} bytes, sha256=${meta.sha256.slice(0, 12)}…).`,
      );
      if (meta.search) {
        const { counts, sizeBytes, sha256 } = meta.search;
        console.log(
          `Search database: ${counts.localities} localities, ${counts.streets} streets, ${counts.places} places (${sizeBytes} bytes, sha256=${sha256.slice(0, 12)}…).`,
        );
      }
      return;
    }
    case 'status':
      return printStatus(app);
    case 'jobs': {
      const limit = Number(stringFlag(flags, 'limit') ?? 15);
      const jobs = await app.get(GeoJobsService).list({ limit });
      for (const job of jobs) {
        console.log(
          `${job.id}  ${job.type.padEnd(15)} ${job.status.padEnd(9)} ${String(job.progress).padStart(3)}%  ${job.createdAt.toISOString().slice(0, 16)}  ${job.error ?? ''}`,
        );
      }
      return;
    }
    case 'job': {
      requireArgs(args, 1, 'oam job <id>');
      return printJob(app, args[0]);
    }
    default:
      throw new Error(`Unknown command "${command}". Run "oam help".`);
  }
}

const WAIT_POLL_INTERVAL_MS = 2_000;
const FOLLOW_UP_GRACE_MS = 500;

/**
 * Polls a job already claimed by the background worker until it leaves
 * PENDING/RUNNING, emitting progress updates when they change.
 */
export async function waitForWorkerJob(
  findOne: (id: string) => Promise<{
    type: string;
    status: GeoJobStatus;
    progress: number;
  }>,
  jobId: string,
  opts?: { pollMs?: number; onProgress?: (line: string) => void },
): Promise<GeoJobStatus> {
  const pollMs = opts?.pollMs ?? WAIT_POLL_INTERVAL_MS;
  const log = opts?.onProgress ?? ((line: string) => console.log(line));
  let lastProgress = -1;
  while (true) {
    const job = await findOne(jobId);
    if (
      job.status !== GeoJobStatus.PENDING &&
      job.status !== GeoJobStatus.RUNNING
    ) {
      return job.status;
    }
    if (job.progress !== lastProgress) {
      lastProgress = job.progress;
      log(`  … ${job.type} (${job.status.toLowerCase()} ${job.progress}%)`);
    }
    await sleep(pollMs);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * After queueing: without --wait, say how to follow the job. With --wait, run
 * it here — or follow it to completion if the background worker claimed it —
 * then wait for any follow-up routing and basemap builds it queues.
 */
async function afterQueue(
  app: INestApplicationContext,
  jobId: string,
  wait: boolean,
): Promise<void> {
  if (!wait) {
    console.log(`Job ${jobId} queued. Follow it with: oam job ${jobId}`);
    return;
  }
  const executor = app.get(GeoJobExecutorService);
  const jobs = app.get(GeoJobsService);
  const prisma = app.get(PrismaService);
  const rootJob = await jobs.findOne(jobId);
  const rootCreatedAt = rootJob.createdAt;
  const seen = new Set<string>();
  let next: string | null = jobId;

  while (next) {
    seen.add(next);
    const ran = await executor.runNow(next);
    if (!ran) {
      const current = await jobs.findOne(next);
      if (
        current.status === GeoJobStatus.PENDING ||
        current.status === GeoJobStatus.RUNNING
      ) {
        console.log(`Job ${next} claimed by worker; waiting for completion…`);
        await waitForWorkerJob((id) => jobs.findOne(id), next);
      }
    }
    await printJob(app, next);
    const job = await jobs.findOne(next);
    if (job.status !== GeoJobStatus.COMPLETED) {
      process.exitCode = 1;
      return;
    }
    // Give the background worker a brief moment to enqueue follow-up jobs
    // after marking IMPORT_COUNTRY complete.
    if (!ran && job.type === 'IMPORT_COUNTRY') {
      await sleep(FOLLOW_UP_GRACE_MS);
    }
    const followUp = await prisma.geoJob.findFirst({
      where: {
        id: { notIn: [...seen] },
        type: { in: ['REBUILD_ROUTING', 'BUILD_TILES'] },
        status: {
          in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING, GeoJobStatus.FAILED],
        },
        createdAt: { gte: rootCreatedAt },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    next = followUp ? followUp.id : null;
  }
}

async function printStatus(app: INestApplicationContext): Promise<void> {
  const countries = await app.get(GeoCountryQueryService).listCountries();
  if (countries.length === 0) {
    console.log('No country installed. Start with: oam add ml');
  }
  for (const c of countries) {
    const data = c.osmDataTimestamp?.toISOString().slice(0, 10) ?? 'never';
    console.log(
      `${c.code}  ${c.name.padEnd(26)} ${c.status.padEnd(8)} OSM ${data}  ` +
        `${c.counts.places} places, ${c.counts.streets} streets  ` +
        `schedule ${c.updateSchedule ?? 'default'}` +
        (c.activeJob ? `  [${c.activeJob.type} ${c.activeJob.progress}%]` : ''),
    );
  }
  const active = await app.get(GeoJobsService).listActive();
  const global = active.filter((j) => !j.countryId);
  for (const job of global) {
    console.log(`${job.type} ${job.status} ${job.progress}% (${job.id})`);
  }
}

async function printJob(
  app: INestApplicationContext,
  id: string,
): Promise<void> {
  const job = await app.get(GeoJobsService).findOne(id);
  console.log(`${job.type} ${job.status} ${job.progress}%  ${job.error ?? ''}`);
  for (const step of (job.steps as unknown as JobStep[]) ?? []) {
    const mark =
      { done: '✔', failed: '✖', skipped: '–', running: '…', pending: ' ' }[
        step.status
      ] ?? ' ';
    console.log(
      `  ${mark} ${step.label}${step.detail ? `: ${step.detail}` : ''}`,
    );
  }
  const logs =
    (job.logs as Array<{ at: string; level: string; message: string }>) ?? [];
  for (const entry of logs.slice(-10)) {
    console.log(
      `    ${entry.at.slice(11, 19)} ${entry.level.padEnd(5)} ${entry.message}`,
    );
  }
}

function printCatalogue(installed: Set<string>): void {
  for (const country of AFRICAN_COUNTRIES) {
    console.log(
      `${installed.has(country.code) ? '●' : ' '} ${country.code}  ${country.name.padEnd(26)} ${country.geofabrik}`,
    );
  }
  console.log('\n● installed. Add one with: oam add <code>');
}

/** A file of the data folder can be given by its name alone. */
function inDataDir(file: string): string {
  return existsSync(file) ? file : resolve(dataDir(), file);
}

function countByLevel(areas: Array<{ level: number }>): string {
  const counts = new Map<number, number>();
  for (const { level } of areas) {
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a - b)
    .map(([level, count]) => `${count} of level ${level}`)
    .join(', ');
}

function requireArgs(args: string[], count: number, usage: string): void {
  if (args.length < count) throw new Error(`Usage: ${usage}`);
}

function stringFlag(
  flags: Map<string, string | true>,
  name: string,
): string | undefined {
  const value = flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message =
      error instanceof Error
        ? ((error as { response?: { message?: string } }).response?.message ??
          error.message)
        : String(error);
    console.error(`oam: ${message}`);
    process.exit(1);
  });
}
