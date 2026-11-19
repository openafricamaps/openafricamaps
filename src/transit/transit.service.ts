import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { LatLng } from '../public-api/coordinates.types';
import { normalizeQuery } from '../public-api/geocoding/local/local-query';
import { formatGtfsTime } from './gtfs.parser';

export interface TransitStopResult {
  id: string;
  stopCode: string | null;
  name: string;
  location: LatLng;
  distanceMeters?: number;
}

export interface TransitRouteResult {
  id: string;
  shortName: string | null;
  longName: string;
  routeType: number;
  color: string | null;
  textColor: string | null;
  agencyName: string | null;
}

export interface TransitLegPlan {
  kind: 'walk' | 'transit';
  from: { name: string; location: LatLng; stopId?: string };
  to: { name: string; location: LatLng; stopId?: string };
  durationSeconds: number;
  distanceMeters?: number;
  departureTime?: string;
  arrivalTime?: string;
  route?: {
    id: string;
    shortName: string | null;
    longName: string;
    routeType: number;
    color: string | null;
  };
  headsign?: string | null;
  stopCount?: number;
}

export interface TransitItinerary {
  durationSeconds: number;
  transfers: number;
  departureTime: string;
  arrivalTime: string;
  legs: TransitLegPlan[];
}

export interface StopTimeNode {
  tripId: string;
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLng: number;
  stopSequence: number;
  arrivalSeconds: number;
  departureSeconds: number;
  routeId: string;
  routeShortName: string | null;
  routeLongName: string;
  routeType: number;
  routeColor: string | null;
  headsign: string | null;
}

export interface NearbyCandidateStop {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
}

const WALK_SPEED_MPS = 1.25;
const MIN_TRANSFER_SECONDS = 180;
const MAX_TRANSFER_WALK_METERS = 300;

@Injectable()
export class TransitService {
  constructor(private readonly prisma: PrismaService) {}

  async nearbyStops(opts: {
    at?: LatLng;
    radiusMeters: number;
    query?: string;
    countryCode?: string;
    limit: number;
  }): Promise<TransitStopResult[]> {
    const conditions: Prisma.Sql[] = [];
    if (opts.countryCode) {
      conditions.push(
        Prisma.sql`c.code = ${opts.countryCode.trim().toUpperCase()}`,
      );
    }
    if (opts.query) {
      const norm = `%${normalizeQuery(opts.query)}%`;
      conditions.push(Prisma.sql`s."nameNormalized" LIKE ${norm}`);
    }
    if (opts.at) {
      conditions.push(
        Prisma.sql`ST_DWithin(s.location, ST_SetSRID(ST_MakePoint(${opts.at.longitude}, ${opts.at.latitude}), 4326)::geography, ${opts.radiusMeters})`,
      );
    }

    const whereSql =
      conditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
        : Prisma.empty;

    const distanceExpr = opts.at
      ? Prisma.sql`ST_Distance(s.location, ST_SetSRID(ST_MakePoint(${opts.at.longitude}, ${opts.at.latitude}), 4326)::geography)`
      : Prisma.sql`NULL::double precision`;

    const orderExpr = opts.at
      ? Prisma.sql`distance ASC`
      : Prisma.sql`s.name ASC`;

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        stopCode: string | null;
        name: string;
        latitude: number;
        longitude: number;
        distance: number | null;
      }>
    >`
      SELECT
        s.id,
        s."stopCode",
        s.name,
        s.latitude,
        s.longitude,
        ${distanceExpr} AS distance
      FROM transit_stops s
      JOIN countries c ON c.id = s."countryId"
      ${whereSql}
      ORDER BY ${orderExpr}
      LIMIT ${opts.limit}
    `;

    return rows.map((r) => ({
      id: r.id,
      stopCode: r.stopCode,
      name: r.name,
      location: { latitude: r.latitude, longitude: r.longitude },
      ...(typeof r.distance === 'number'
        ? { distanceMeters: Math.round(r.distance) }
        : {}),
    }));
  }

  async listRoutes(opts: {
    countryCode?: string;
    routeType?: number;
    limit: number;
  }): Promise<TransitRouteResult[]> {
    const rows = await this.prisma.transitRoute.findMany({
      where: {
        ...(opts.countryCode
          ? { country: { code: opts.countryCode.trim().toUpperCase() } }
          : {}),
        ...(opts.routeType !== undefined ? { routeType: opts.routeType } : {}),
      },
      take: opts.limit,
      orderBy: [{ shortName: 'asc' }, { longName: 'asc' }],
      include: {
        feed: { select: { agencyName: true } },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      shortName: r.shortName,
      longName: r.longName,
      routeType: r.routeType,
      color: r.color,
      textColor: r.textColor,
      agencyName: r.feed.agencyName ?? null,
    }));
  }

  async planTrip(opts: {
    from: LatLng;
    to: LatLng;
    departAfterSeconds: number;
    maxWalkMeters: number;
    limit: number;
  }): Promise<TransitItinerary[]> {
    const [boardStops, alightStops] = await Promise.all([
      this.nearbyRawStops(opts.from, opts.maxWalkMeters, 15),
      this.nearbyRawStops(opts.to, opts.maxWalkMeters, 15),
    ]);

    if (boardStops.length === 0 || alightStops.length === 0) return [];

    const candidateStopIds = [
      ...new Set([
        ...boardStops.map((s) => s.id),
        ...alightStops.map((s) => s.id),
      ]),
    ];

    const tripIdsRows = await this.prisma.$queryRaw<Array<{ tripId: string }>>`
      SELECT DISTINCT st."tripId"
      FROM transit_stop_times st
      WHERE st."stopId" IN (${Prisma.join(candidateStopIds)})
        AND st."departureSeconds" >= ${opts.departAfterSeconds}
        AND st."departureSeconds" <= ${opts.departAfterSeconds + 14400}
      LIMIT 400
    `;

    if (tripIdsRows.length === 0) return [];
    const tripIds = tripIdsRows.map((r) => r.tripId);

    const stopTimes = await this.prisma.$queryRaw<StopTimeNode[]>`
      SELECT
        st."tripId",
        st."stopId",
        s.name AS "stopName",
        s.latitude AS "stopLat",
        s.longitude AS "stopLng",
        st."stopSequence",
        st."arrivalSeconds",
        st."departureSeconds",
        t."routeId",
        r."shortName" AS "routeShortName",
        r."longName" AS "routeLongName",
        r."routeType",
        r.color AS "routeColor",
        t.headsign
      FROM transit_stop_times st
      JOIN transit_stops s ON s.id = st."stopId"
      JOIN transit_trips t ON t.id = st."tripId"
      JOIN transit_routes r ON r.id = t."routeId"
      WHERE st."tripId" IN (${Prisma.join(tripIds)})
      ORDER BY st."tripId" ASC, st."stopSequence" ASC
    `;

    return planTransitItineraries({
      from: opts.from,
      to: opts.to,
      departAfterSeconds: opts.departAfterSeconds,
      boardStops,
      alightStops,
      stopTimes,
      limit: opts.limit,
    });
  }

  private async nearbyRawStops(
    at: LatLng,
    radiusMeters: number,
    limit: number,
  ): Promise<NearbyCandidateStop[]> {
    const rows = await this.prisma.$queryRaw<NearbyCandidateStop[]>`
      SELECT
        id,
        name,
        latitude,
        longitude,
        ST_Distance(location, ST_SetSRID(ST_MakePoint(${at.longitude}, ${at.latitude}), 4326)::geography) AS "distanceMeters"
      FROM transit_stops
      WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${at.longitude}, ${at.latitude}), 4326)::geography, ${radiusMeters})
      ORDER BY "distanceMeters" ASC
      LIMIT ${limit}
    `;
    return rows;
  }
}

/**
 * Pure GTFS direct + 1-transfer transit itinerary planner.
 */
export function planTransitItineraries(input: {
  from: LatLng;
  to: LatLng;
  departAfterSeconds: number;
  boardStops: NearbyCandidateStop[];
  alightStops: NearbyCandidateStop[];
  stopTimes: StopTimeNode[];
  limit: number;
}): TransitItinerary[] {
  const boardMap = new Map(input.boardStops.map((s) => [s.id, s]));
  const alightMap = new Map(input.alightStops.map((s) => [s.id, s]));

  const tripsById = new Map<string, StopTimeNode[]>();
  const boardingsByStop = new Map<string, StopTimeNode[]>();
  for (const node of input.stopTimes) {
    let list = tripsById.get(node.tripId);
    if (!list) {
      list = [];
      tripsById.set(node.tripId, list);
    }
    list.push(node);

    let stopList = boardingsByStop.get(node.stopId);
    if (!stopList) {
      stopList = [];
      boardingsByStop.set(node.stopId, stopList);
    }
    stopList.push(node);
  }
  for (const list of tripsById.values()) {
    list.sort((a, b) => a.stopSequence - b.stopSequence);
  }

  const results: TransitItinerary[] = [];
  const seenKeys = new Set<string>();

  // 1) Direct trips
  for (const nodes of tripsById.values()) {
    for (let i = 0; i < nodes.length; i++) {
      const board = nodes[i];
      const boardCand = boardMap.get(board.stopId);
      if (!boardCand) continue;
      if (board.departureSeconds < input.departAfterSeconds) continue;

      for (let j = i + 1; j < nodes.length; j++) {
        const alight = nodes[j];
        const alightCand = alightMap.get(alight.stopId);
        if (!alightCand) continue;

        const key = `direct:${board.tripId}:${board.stopId}:${alight.stopId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const walkInSec = Math.round(boardCand.distanceMeters / WALK_SPEED_MPS);
        const walkOutSec = Math.round(
          alightCand.distanceMeters / WALK_SPEED_MPS,
        );
        const departSec = board.departureSeconds - walkInSec;
        const arriveSec = alight.arrivalSeconds + walkOutSec;
        const legs: TransitLegPlan[] = [];

        if (boardCand.distanceMeters > 10) {
          legs.push(walkLeg('Origin', input.from, boardCand, walkInSec));
        }
        legs.push(transitLeg(board, alight, j - i + 1));
        if (alightCand.distanceMeters > 10) {
          legs.push(
            walkOutLeg(alightCand, 'Destination', input.to, walkOutSec),
          );
        }

        results.push({
          durationSeconds: Math.max(0, arriveSec - departSec),
          transfers: 0,
          departureTime: formatGtfsTime(departSec),
          arrivalTime: formatGtfsTime(arriveSec),
          legs,
        });
      }
    }
  }

  // 2) 1-transfer trips
  for (const nodes1 of tripsById.values()) {
    for (let i = 0; i < nodes1.length; i++) {
      const board1 = nodes1[i];
      const boardCand = boardMap.get(board1.stopId);
      if (!boardCand || board1.departureSeconds < input.departAfterSeconds) {
        continue;
      }

      for (let x = i + 1; x < nodes1.length; x++) {
        const transferOut = nodes1[x];
        // Collect candidate second legs at exact same stop or within MAX_TRANSFER_WALK_METERS
        const transferCandidates = candidateTransferNodes(
          transferOut,
          boardingsByStop,
        );
        for (const {
          node: board2,
          walkSeconds: transferWalkSec,
        } of transferCandidates) {
          if (board2.tripId === board1.tripId) continue;
          const minBoard2 =
            transferOut.arrivalSeconds +
            Math.max(MIN_TRANSFER_SECONDS, transferWalkSec + 60);
          if (board2.departureSeconds < minBoard2) continue;

          const nodes2 = tripsById.get(board2.tripId);
          if (!nodes2) continue;
          const idx2 = nodes2.findIndex(
            (n) =>
              n.stopId === board2.stopId &&
              n.stopSequence === board2.stopSequence,
          );
          if (idx2 < 0) continue;

          for (let j = idx2 + 1; j < nodes2.length; j++) {
            const alight2 = nodes2[j];
            const alightCand = alightMap.get(alight2.stopId);
            if (!alightCand) continue;

            const key = `1x:${board1.routeId}:${board2.routeId}:${board1.stopId}:${alight2.stopId}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);

            const walkInSec = Math.round(
              boardCand.distanceMeters / WALK_SPEED_MPS,
            );
            const walkOutSec = Math.round(
              alightCand.distanceMeters / WALK_SPEED_MPS,
            );
            const departSec = board1.departureSeconds - walkInSec;
            const arriveSec = alight2.arrivalSeconds + walkOutSec;
            const legs: TransitLegPlan[] = [];

            if (boardCand.distanceMeters > 10) {
              legs.push(walkLeg('Origin', input.from, boardCand, walkInSec));
            }
            legs.push(transitLeg(board1, transferOut, x - i + 1));
            if (transferOut.stopId !== board2.stopId) {
              legs.push({
                kind: 'walk',
                from: {
                  name: transferOut.stopName,
                  location: {
                    latitude: transferOut.stopLat,
                    longitude: transferOut.stopLng,
                  },
                  stopId: transferOut.stopId,
                },
                to: {
                  name: board2.stopName,
                  location: {
                    latitude: board2.stopLat,
                    longitude: board2.stopLng,
                  },
                  stopId: board2.stopId,
                },
                durationSeconds: transferWalkSec,
                distanceMeters: Math.round(transferWalkSec * WALK_SPEED_MPS),
              });
            }
            legs.push(transitLeg(board2, alight2, j - idx2 + 1));
            if (alightCand.distanceMeters > 10) {
              legs.push(
                walkOutLeg(alightCand, 'Destination', input.to, walkOutSec),
              );
            }

            results.push({
              durationSeconds: Math.max(0, arriveSec - departSec),
              transfers: 1,
              departureTime: formatGtfsTime(departSec),
              arrivalTime: formatGtfsTime(arriveSec),
              legs,
            });
          }
        }
      }
    }
  }

  return results
    .sort((a, b) => {
      if (a.durationSeconds !== b.durationSeconds) {
        return a.durationSeconds - b.durationSeconds;
      }
      return a.transfers - b.transfers;
    })
    .slice(0, input.limit);
}

function candidateTransferNodes(
  transferOut: StopTimeNode,
  boardingsByStop: Map<string, StopTimeNode[]>,
): Array<{ node: StopTimeNode; walkSeconds: number }> {
  const out: Array<{ node: StopTimeNode; walkSeconds: number }> = [];
  for (const node of boardingsByStop.get(transferOut.stopId) ?? []) {
    out.push({ node, walkSeconds: 0 });
  }
  for (const [stopId, nodes] of boardingsByStop.entries()) {
    if (stopId === transferOut.stopId || nodes.length === 0) continue;
    const sample = nodes[0];
    const dist = haversineMeters(
      transferOut.stopLat,
      transferOut.stopLng,
      sample.stopLat,
      sample.stopLng,
    );
    if (dist <= MAX_TRANSFER_WALK_METERS) {
      const walkSeconds = Math.round(dist / WALK_SPEED_MPS);
      for (const node of nodes) out.push({ node, walkSeconds });
    }
  }
  return out;
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function walkLeg(
  label: string,
  from: LatLng,
  toStop: NearbyCandidateStop,
  durationSeconds: number,
): TransitLegPlan {
  return {
    kind: 'walk',
    from: { name: label, location: from },
    to: {
      name: toStop.name,
      location: { latitude: toStop.latitude, longitude: toStop.longitude },
      stopId: toStop.id,
    },
    durationSeconds,
    distanceMeters: Math.round(toStop.distanceMeters),
  };
}

function walkOutLeg(
  fromStop: NearbyCandidateStop,
  label: string,
  to: LatLng,
  durationSeconds: number,
): TransitLegPlan {
  return {
    kind: 'walk',
    from: {
      name: fromStop.name,
      location: { latitude: fromStop.latitude, longitude: fromStop.longitude },
      stopId: fromStop.id,
    },
    to: { name: label, location: to },
    durationSeconds,
    distanceMeters: Math.round(fromStop.distanceMeters),
  };
}

function transitLeg(
  board: StopTimeNode,
  alight: StopTimeNode,
  stopCount: number,
): TransitLegPlan {
  return {
    kind: 'transit',
    from: {
      name: board.stopName,
      location: { latitude: board.stopLat, longitude: board.stopLng },
      stopId: board.stopId,
    },
    to: {
      name: alight.stopName,
      location: { latitude: alight.stopLat, longitude: alight.stopLng },
      stopId: alight.stopId,
    },
    durationSeconds: Math.max(
      0,
      alight.arrivalSeconds - board.departureSeconds,
    ),
    departureTime: formatGtfsTime(board.departureSeconds),
    arrivalTime: formatGtfsTime(alight.arrivalSeconds),
    route: {
      id: board.routeId,
      shortName: board.routeShortName,
      longName: board.routeLongName,
      routeType: board.routeType,
      color: board.routeColor,
    },
    headsign: board.headsign,
    stopCount,
  };
}
