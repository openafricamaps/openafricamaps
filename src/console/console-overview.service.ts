import { Injectable, Optional } from '@nestjs/common';
import { CountryStatus, GeoJobStatus } from '@prisma/client';
import { AFRICAN_COUNTRIES } from '../geo-ops/catalog/africa-countries';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_API_FEATURES } from '../public-api/controllers/root-capabilities';
import { ApiKeysService } from './api-keys.service';

@Injectable()
export class ConsoleOverviewService {
  constructor(
    @Optional() private readonly prisma: PrismaService | undefined,
    private readonly apiKeys: ApiKeysService,
  ) {}

  async getOverview() {
    const usage = await this.apiKeys.usageReport({ days: 30 });
    const keys = await this.apiKeys.listKeys();
    const activeKeys = keys.filter((k) => k.revokedAt === null).length;

    let countriesReady = 0;
    let countriesInstalled = 0;
    let placesTotal = 0;
    let customPlacesTotal = 0;
    let geofencesActive = 0;
    let trackedAssetsTotal = 0;
    let runningJobs = 0;
    let recentJobs: Array<{
      id: string;
      type: string;
      status: string;
      progress: number;
      currentStep: string | null;
      countryCode: string | null;
      createdAt: string;
    }> = [];

    if (this.prisma?.country) {
      const [
        installedCountries,
        placesCount,
        customCount,
        gfCount,
        assetsCount,
        jobs,
      ] = await Promise.all([
        this.prisma.country
          .findMany({ select: { status: true } })
          .catch((): Array<{ status: CountryStatus }> => []),
        this.prisma.place.count().catch(() => 0),
        this.prisma.place
          .count({ where: { source: 'CUSTOM' } })
          .catch(() => 0),
        this.prisma.geofence
          ? this.prisma.geofence
              .count({ where: { active: true } })
              .catch(() => 0)
          : Promise.resolve(0),
        this.prisma.trackedAsset
          ? this.prisma.trackedAsset.count().catch(() => 0)
          : Promise.resolve(0),
        this.prisma.geoJob
          ? this.prisma.geoJob
              .findMany({
                orderBy: { createdAt: 'desc' },
                take: 8,
                include: { country: { select: { code: true } } },
              })
              .catch(
                (): Array<{
                  id: string;
                  type: string;
                  status: GeoJobStatus;
                  progress: number;
                  currentStep: string | null;
                  country: { code: string } | null;
                  createdAt: Date;
                }> => [],
              )
          : Promise.resolve(
              [] as Array<{
                id: string;
                type: string;
                status: GeoJobStatus;
                progress: number;
                currentStep: string | null;
                country: { code: string } | null;
                createdAt: Date;
              }>,
            ),
      ]);

      countriesInstalled = installedCountries.length;
      countriesReady = installedCountries.filter(
        (c) => c.status === CountryStatus.READY,
      ).length;
      placesTotal = placesCount;
      customPlacesTotal = customCount;
      geofencesActive = gfCount;
      trackedAssetsTotal = assetsCount;
      runningJobs = jobs.filter(
        (j) =>
          j.status === GeoJobStatus.RUNNING || j.status === GeoJobStatus.PENDING,
      ).length;
      recentJobs = jobs.map((j) => ({
        id: j.id,
        type: j.type,
        status: j.status,
        progress: j.progress,
        currentStep: j.currentStep,
        countryCode: j.country?.code ?? null,
        createdAt: j.createdAt.toISOString(),
      }));
    }

    return {
      kpis: {
        requests30d: usage.totals.requests,
        units30d: usage.totals.units,
        errors30d: usage.totals.errors,
        estimatedCostUsd30d: usage.totals.estimatedCostUsd ?? 0,
        activeKeys,
        totalKeys: keys.length,
        countriesCatalog: AFRICAN_COUNTRIES.length,
        countriesInstalled,
        countriesReady,
        placesTotal,
        customPlacesTotal,
        geofencesActive,
        trackedAssetsTotal,
        runningJobs,
      },
      usageSeries: usage.days,
      usageByDomain: usage.byDomain,
      recentJobs,
      capabilities: PUBLIC_API_FEATURES,
    };
  }
}
