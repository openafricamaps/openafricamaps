import { Injectable, NotFoundException } from '@nestjs/common';
import { GeoJobStatus, GeoJobType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Lecture des travaux géographiques (file décrite dans `GeoJobQueueService`). */
@Injectable()
export class GeoJobsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Travail en attente ou en cours pour ce pays, s'il y en a un. */
  findActiveForCountry(countryId: string) {
    return this.prisma.geoJob.findFirst({
      where: {
        countryId,
        status: { in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING] },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const job = await this.prisma.geoJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException('Job not found.');
    return job;
  }

  /** Travaux d'un pays, du plus récent au plus ancien. */
  list(params: {
    countryId?: string;
    type?: GeoJobType;
    status?: GeoJobStatus;
    limit?: number;
  }) {
    return this.prisma.geoJob.findMany({
      where: {
        ...(params.countryId ? { countryId: params.countryId } : {}),
        ...(params.type ? { type: params.type } : {}),
        ...(params.status ? { status: params.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(params.limit ?? 25, 100),
    });
  }

  /** Travaux en attente ou en cours, tous pays confondus. */
  listActive() {
    return this.prisma.geoJob.findMany({
      where: { status: { in: [GeoJobStatus.PENDING, GeoJobStatus.RUNNING] } },
      orderBy: { createdAt: 'asc' },
    });
  }
}
