import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { dataPath } from '../tools/data-dir';
import { currentVersion } from '../tools/versioned-dir';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Liveness probe for orchestrators: answers without touching anything.
   * `GET /health` checks the database, Redis, OSRM and the basemap.
   */
  @Get('live')
  @Public()
  @ApiOperation({ summary: 'Liveness probe (no dependency checked)' })
  live() {
    return { status: 'ok' };
  }

  @Get()
  @Public()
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

    const [basemap, osrmStatus] = await Promise.all([
      currentVersion(dataPath('tiles')),
      this.checkOsrm(),
    ]);

    return {
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbStatus,
        redis: redisStatus,
        basemap: basemap ? `version ${basemap}` : 'not built',
        osrm: osrmStatus,
      },
    };
  }

  /**
   * OSRM runs outside Node: a `nearest` query proves it answers, wherever
   * the installed countries are. `OSRM_BASE_URL` peut porter plusieurs URL séparées
   * par des virgules (repli en cascade, voir `osrm.provider.ts`) : on ne
   * vérifie que la première, l'instance réellement utilisée en premier.
   */
  private async checkOsrm(): Promise<'ok' | 'error'> {
    const first = (process.env.OSRM_BASE_URL ?? 'http://localhost:5001')
      .split(',')[0]
      ?.trim();
    const osrmUrl = (first || 'http://localhost:5001').replace(/\/+$/, '');
    try {
      const res = await fetch(`${osrmUrl}/nearest/v1/driving/0,0`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return 'error';
      const body = (await res.json()) as { code?: string };
      return body.code === 'Ok' ? 'ok' : 'error';
    } catch {
      return 'error';
    }
  }
}
