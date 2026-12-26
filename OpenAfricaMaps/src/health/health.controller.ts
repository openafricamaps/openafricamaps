import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CountryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { dataPath } from '../tools/data-dir';
import { currentVersion } from '../tools/versioned-dir';
import { dedicatedEngineUrls } from '../public-api/routing/osrm/osrm.config';
import { engineAnswers } from '../public-api/routing/osrm/engine-check';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Liveness probe for orchestrators: answers without touching anything.
   * `GET /health/ready` returns HTTP 503 if PostgreSQL is unreachable.
   * `GET /health` reports detailed status for DB, Redis, OSRM and basemap.
   */
  @Get('live')
  @ApiOperation({ summary: 'Liveness probe (no dependency checked)' })
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe (HTTP 503 when PostgreSQL is unavailable)',
  })
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        reason: 'database_unavailable',
      });
    }
    const countries = await this.readyCountryCodes();
    return {
      status: 'ready',
      timestamp: new Date().toISOString(),
      countries,
    };
  }

  @Get()
  @ApiOperation({ summary: 'Health check endpoint' })
  async check() {
    let dbStatus = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'error';
    }

    const redisHealthy = await this.redis.healthCheck();
    const redisStatus = redisHealthy ? 'ok' : 'disconnected';

    const [motoUrl] = dedicatedEngineUrls('motorcycle');
    const [basemap, osrmStatus, osrmMotoStatus, countries] = await Promise.all([
      currentVersion(dataPath('tiles')),
      this.checkOsrmUrl(process.env.OSRM_BASE_URL ?? 'http://localhost:5001'),
      motoUrl ? this.checkOsrmUrl(motoUrl) : Promise.resolve(null),
      dbStatus === 'ok' ? this.readyCountryCodes() : Promise.resolve([]),
    ]);

    return {
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      countries,
      services: {
        database: dbStatus,
        redis: redisStatus,
        basemap: basemap ? `version ${basemap}` : 'not built',
        osrm: osrmStatus,
        ...(osrmMotoStatus ? { osrmMoto: osrmMotoStatus } : {}),
      },
    };
  }

  private async readyCountryCodes(): Promise<string[]> {
    try {
      const rows = await this.prisma.country.findMany({
        where: { status: CountryStatus.READY },
        select: { code: true },
        orderBy: { code: 'asc' },
      });
      return rows.map((r) => r.code);
    } catch {
      return [];
    }
  }

  /**
   * Multiple comma-separated URLs are supported (cascade fallback); only the
   * primary instance is probed here.
   */
  private async checkOsrmUrl(rawUrls: string): Promise<'ok' | 'error'> {
    const first = rawUrls.split(',')[0]?.trim();
    return (await engineAnswers(first || 'http://localhost:5001'))
      ? 'ok'
      : 'error';
  }
}
