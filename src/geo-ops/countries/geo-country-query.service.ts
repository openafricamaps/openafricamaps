import { Injectable, NotFoundException } from '@nestjs/common';
import { GeoJobStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AFRICAN_COUNTRIES } from '../catalog/africa-countries';
import { deriveOpsStatus } from '../country-ops-status';
import { GeoJobsService } from '../geo-jobs.service';
import { GeoPipelineService } from '../geo-pipeline.service';
import { boundaryBreakdown } from './boundary-breakdown.query';

/**
 * Pays tels que le back-office les pilote. L'état est DÉRIVÉ des faits à
 * chaque lecture (voir `deriveOpsStatus`), jamais stocké.
 */
@Injectable()
export class GeoCountryQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: GeoJobsService,
    private readonly pipeline: GeoPipelineService,
  ) {}

  /** Catalogue complet des 54 pays africains enrichi de l'état installé en base. */
  async listCatalog() {
    const installed = await this.listCountries();
    const byCode = new Map(
      installed.map((c) => [c.code.toUpperCase(), c]),
    );
    return AFRICAN_COUNTRIES.map((entry) => {
      const row = byCode.get(entry.code.toUpperCase()) ?? null;
      return {
        ...entry,
        installed: row !== null,
        country: row,
      };
    });
  }

  /** Liste des pays, avec leur état de pilotage et leurs compteurs. */
  async listCountries() {
    const countries = await this.prisma.country.findMany({
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        iso3: true,
        name: true,
        status: true,
        osmRegion: true,
        updateSchedule: true,
        lastImportedAt: true,
        osmDataTimestamp: true,
        osmCheckedAt: true,
      },
    });

    // Un seul aller-retour pour tous les travaux actifs : une requête par pays
    // ferait N+1 sur une page qui les liste tous.
    const activeJobs = await this.prisma.geoJob.findMany({
      where: { status: { in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING] } },
      select: { id: true, countryId: true, type: true, progress: true },
    });
    const jobByCountry = new Map(
      activeJobs.filter((j) => j.countryId).map((j) => [j.countryId!, j]),
    );

    return Promise.all(
      countries.map(async (country) => {
        const activeJob = jobByCountry.get(country.id) ?? null;
        const counts = await this.pipeline.countryCounts(country.id);

        return {
          ...country,
          counts,
          activeJob,
          opsStatus: deriveOpsStatus(country, activeJob, counts),
        };
      }),
    );
  }

  async findCountry(countryId: string) {
    const country = await this.prisma.country.findFirst({
      // Accepte l'identifiant ou le code ISO : une URL d'administration écrite
      // à la main utilisera « ml », pas un cuid.
      where: {
        OR: [{ id: countryId }, { code: countryId.toUpperCase() }],
      },
      include: { levelLabels: { orderBy: { level: 'asc' } } },
    });
    if (!country) throw new NotFoundException("Ce pays n'existe pas.");

    const activeJob = await this.jobs.findActiveForCountry(country.id);
    const counts = await this.pipeline.countryCounts(country.id);

    return {
      ...country,
      counts,
      activeJob,
      opsStatus: deriveOpsStatus(country, activeJob, counts),
      boundaries: await boundaryBreakdown(this.prisma, country.id),
    };
  }
}
