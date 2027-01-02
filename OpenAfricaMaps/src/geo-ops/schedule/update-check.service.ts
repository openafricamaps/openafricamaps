import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { CountryStatus, GeoJobStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { regionOf, remoteExtractTimestamp } from '../../sync/pbf/extract';
import { isNewerPublication } from '../../sync/pbf/publication-date';
import { GeoJobLauncherService } from '../countries/geo-job-launcher.service';
import {
  DEFAULT_SCHEDULE,
  DEFAULT_WINDOW,
  isDue,
  parseSchedule,
  parseWindow,
} from './update-schedule';
import { setting } from '../../settings/runtime-settings';

export type UpdateCheckOutcome =
  | { country: string; result: 'queued'; jobId: string; reason: string }
  | { country: string; result: 'up-to-date' | 'busy' | 'unreachable' };

/** How often the worker looks for due countries. */
const TICK_MS = 10 * 60_000;

/**
 * Keeps imported countries in sync with OpenStreetMap.
 *
 * In the worker, every 10 minutes: for each imported, enabled country whose
 * schedule is due (see `update-schedule.ts`), ask Geofabrik whether a newer
 * extract exists (HEAD request) and, if so, queue a re-import. The re-import
 * then queues a routing rebuild. A country with nothing new costs one HEAD
 * request.
 *
 * Schedule: `Country.updateSchedule`, else OAM_UPDATE_SCHEDULE (administration,
 * then .env), else weekly.
 */
@Injectable()
export class UpdateCheckService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UpdateCheckService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly launcher: GeoJobLauncherService,
  ) {}

  onModuleInit(): void {
    if (process.env.GEO_WORKER_ENABLED === 'false') return;
    // Fail at startup, not at 3 a.m.: validate the configuration now.
    parseSchedule(setting('OAM_UPDATE_SCHEDULE'));
    parseWindow(setting('OAM_UPDATE_WINDOW'));
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log(
      `Update scheduler started (default ${setting('OAM_UPDATE_SCHEDULE') || DEFAULT_SCHEDULE}, window ${setting('OAM_UPDATE_WINDOW') || DEFAULT_WINDOW}).`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const outcomes = await this.checkDue(new Date());
      for (const outcome of outcomes) {
        if (outcome.result === 'queued') {
          this.logger.log(
            `${outcome.country}: ${outcome.reason}, import queued.`,
          );
        }
      }
    } catch (error) {
      this.logger.error(`Update check failed: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  /** Checks the countries whose schedule is due at `now`. */
  async checkDue(now: Date): Promise<UpdateCheckOutcome[]> {
    const window = parseWindow(setting('OAM_UPDATE_WINDOW'));
    const countries = await this.candidates();
    const due = countries.filter((country) =>
      isDue({
        schedule: parseSchedule(
          country.updateSchedule ?? setting('OAM_UPDATE_SCHEDULE'),
        ),
        window,
        lastCheck: latest(country.lastImportedAt, country.osmCheckedAt),
        now,
      }),
    );
    const outcomes: UpdateCheckOutcome[] = [];
    for (const country of due) outcomes.push(await this.check(country, false));
    return outcomes;
  }

  /**
   * Checks countries now, whatever their schedule (`oam update`). With
   * `force`, re-imports even when the extract has not changed.
   */
  async checkNow(
    codes: string[] | null,
    force = false,
  ): Promise<UpdateCheckOutcome[]> {
    const countries = (await this.candidates()).filter(
      (c) => !codes || codes.includes(c.code.toUpperCase()),
    );
    const outcomes: UpdateCheckOutcome[] = [];
    for (const country of countries) {
      outcomes.push(await this.check(country, force));
    }
    return outcomes;
  }

  private candidates() {
    return this.prisma.country.findMany({
      where: {
        status: { not: CountryStatus.DISABLED },
        lastImportedAt: { not: null },
      },
      select: {
        id: true,
        code: true,
        osmRegion: true,
        updateSchedule: true,
        lastImportedAt: true,
        osmCheckedAt: true,
        osmDataTimestamp: true,
      },
      orderBy: { code: 'asc' },
    });
  }

  private async check(
    country: {
      id: string;
      code: string;
      osmRegion: string | null;
      osmDataTimestamp: Date | null;
    },
    force: boolean,
  ): Promise<UpdateCheckOutcome> {
    const busy = await this.prisma.geoJob.findFirst({
      where: {
        countryId: country.id,
        status: { in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING] },
      },
      select: { id: true },
    });
    if (busy) return { country: country.code, result: 'busy' };

    const remote = await remoteExtractTimestamp(regionOf(country));
    await this.prisma.country.update({
      where: { id: country.id },
      data: { osmCheckedAt: new Date() },
    });

    const newer =
      remote !== null &&
      (country.osmDataTimestamp === null ||
        isNewerPublication(remote, country.osmDataTimestamp));
    if (!force && !newer) {
      return {
        country: country.code,
        result: remote === null ? 'unreachable' : 'up-to-date',
      };
    }

    const job = await this.launcher.startImport(
      country.id,
      force ? 'cli' : 'schedule',
    );
    return {
      country: country.code,
      result: 'queued',
      jobId: job.id,
      reason: newer
        ? `new extract of ${remote.toISOString().slice(0, 10)}`
        : 'forced',
    };
  }
}

function latest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
