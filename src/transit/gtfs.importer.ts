import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeQuery } from '../public-api/geocoding/local/local-query';
import { parseGtfsArchive } from './gtfs.parser';

export interface GtfsImportSummary {
  feedId: string;
  countryCode: string;
  name: string;
  stops: number;
  routes: number;
  trips: number;
  stopTimes: number;
}

const STOP_BATCH_SIZE = 500;
const STOP_TIME_BATCH_SIZE = 2000;

@Injectable()
export class GtfsImporter {
  constructor(private readonly prisma: PrismaService) {}

  async importFile(
    countryCode: string,
    zipPath: string,
    feedName?: string,
    feedUrl?: string,
  ): Promise<GtfsImportSummary> {
    const buffer = await readFile(zipPath);
    const derivedName =
      feedName?.trim() ||
      zipPath
        .split(/[/\\]/)
        .pop()
        ?.replace(/\.zip$/i, '') ||
      'gtfs';
    return this.importBuffer(countryCode, derivedName, buffer, feedUrl);
  }

  async importBuffer(
    countryCode: string,
    feedName: string,
    zipBuffer: Buffer,
    feedUrl?: string,
  ): Promise<GtfsImportSummary> {
    const code = countryCode.trim().toUpperCase();
    const country = await this.prisma.country.findUnique({
      where: { code },
      select: { id: true, code: true },
    });
    if (!country) {
      throw new Error(`Country "${code}" is not installed.`);
    }

    const parsed = parseGtfsArchive(zipBuffer);

    return this.prisma.$transaction(async (tx) => {
      // Idempotent re-import for the same (countryId, feedName)
      await tx.transitFeed.deleteMany({
        where: { countryId: country.id, name: feedName },
      });

      const feed = await tx.transitFeed.create({
        data: {
          countryId: country.id,
          name: feedName,
          agencyName: parsed.agencyName ?? null,
          feedUrl: feedUrl ?? null,
        },
      });

      const stopIds = new Set<string>();
      for (let i = 0; i < parsed.stops.length; i += STOP_BATCH_SIZE) {
        const chunk = parsed.stops.slice(i, i + STOP_BATCH_SIZE);
        const values = chunk.map((s) => {
          const compositeId = `${feed.id}:${s.stopId}`;
          stopIds.add(s.stopId);
          return Prisma.sql`(
            ${compositeId},
            ${feed.id},
            ${country.id},
            ${s.stopCode ?? null},
            ${s.name},
            ${normalizeQuery(s.name)},
            ${s.latitude},
            ${s.longitude},
            ST_SetSRID(ST_MakePoint(${s.longitude}, ${s.latitude}), 4326)::geography
          )`;
        });
        await tx.$executeRaw`
          INSERT INTO transit_stops (
            id, "feedId", "countryId", "stopCode", name, "nameNormalized",
            latitude, longitude, location
          ) VALUES ${Prisma.join(values)}
        `;
      }

      const routeIds = new Set<string>();
      const routeData = parsed.routes.map((r) => {
        routeIds.add(r.routeId);
        return {
          id: `${feed.id}:${r.routeId}`,
          feedId: feed.id,
          countryId: country.id,
          shortName: r.shortName ?? null,
          longName: r.longName,
          routeType: r.routeType,
          color: r.color ?? null,
          textColor: r.textColor ?? null,
        };
      });
      if (routeData.length > 0) {
        await tx.transitRoute.createMany({ data: routeData });
      }

      const tripIds = new Set<string>();
      const tripData = parsed.trips
        .filter((t) => routeIds.has(t.routeId))
        .map((t) => {
          tripIds.add(t.tripId);
          return {
            id: `${feed.id}:${t.tripId}`,
            feedId: feed.id,
            routeId: `${feed.id}:${t.routeId}`,
            serviceId: t.serviceId,
            headsign: t.headsign ?? null,
            directionId: t.directionId ?? null,
          };
        });
      if (tripData.length > 0) {
        await tx.transitTrip.createMany({ data: tripData });
      }

      const validStopTimes = parsed.stopTimes
        .filter((st) => tripIds.has(st.tripId) && stopIds.has(st.stopId))
        .map((st) => ({
          tripId: `${feed.id}:${st.tripId}`,
          stopId: `${feed.id}:${st.stopId}`,
          stopSequence: st.stopSequence,
          arrivalSeconds: st.arrivalSeconds,
          departureSeconds: st.departureSeconds,
        }));

      for (let i = 0; i < validStopTimes.length; i += STOP_TIME_BATCH_SIZE) {
        await tx.transitStopTime.createMany({
          data: validStopTimes.slice(i, i + STOP_TIME_BATCH_SIZE),
        });
      }

      return {
        feedId: feed.id,
        countryCode: country.code,
        name: feedName,
        stops: parsed.stops.length,
        routes: routeData.length,
        trips: tripData.length,
        stopTimes: validStopTimes.length,
      };
    });
  }
}
