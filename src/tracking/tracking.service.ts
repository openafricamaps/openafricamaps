import { Injectable, type MessageEvent } from '@nestjs/common';
import { GeofenceEventType, WebhookDeliveryStatus } from '@prisma/client';
import { filter, interval, map, merge, type Observable, Subject } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { PublicApiError, PublicErrorCode } from '../public-api/public-api.errors';
import { GeofenceService, type CoveringGeofenceRow } from './geofence.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';

export interface RecordPositionInput {
  externalId: string;
  name?: string;
  kind?: string;
  latitude: number;
  longitude: number;
  speedMps?: number;
  heading?: number;
  accuracyMeters?: number;
  metadata?: Record<string, unknown>;
  recordedAt?: string | Date;
}

export interface RecordedTransition {
  readonly eventId: string;
  readonly geofenceId: string;
  readonly geofenceName: string;
  readonly eventType: GeofenceEventType;
  readonly occurredAt: string;
}

export interface LiveTrackingMessage {
  readonly kind: 'position' | 'geofence_event';
  readonly assetExternalId: string;
  readonly geofenceId?: string;
  readonly payload: Record<string, unknown>;
}

const STREAM_HEARTBEAT_MS = 25_000;

@Injectable()
export class TrackingService {
  private readonly live$ = new Subject<LiveTrackingMessage>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly geofences: GeofenceService,
    private readonly webhooks: WebhookDispatcherService,
  ) {}

  async recordPositions(items: readonly RecordPositionInput[]) {
    if (!Array.isArray(items) || items.length === 0) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '"positions" must contain 1 to 100 items.',
        'positions',
      );
    }
    if (items.length > 100) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        '"positions" cannot exceed 100 items per request.',
        'positions',
      );
    }

    const processed: Array<{
      externalId: string;
      location: { latitude: number; longitude: number };
      insideGeofenceIds: string[];
      events: RecordedTransition[];
    }> = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const extId = item?.externalId?.trim();
      const lat = Number(item?.latitude);
      const lng = Number(item?.longitude);
      if (
        !extId ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Invalid position at index ${i}: externalId, latitude and longitude are required.`,
          'positions',
        );
      }

      const occurredAt = item.recordedAt ? new Date(item.recordedAt) : new Date();
      if (Number.isNaN(occurredAt.getTime())) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          `Invalid recordedAt timestamp at index ${i}.`,
          'recordedAt',
        );
      }

      const existing = await this.prisma.trackedAsset.findUnique({
        where: { externalId: extId },
      });
      const prevInside = existing?.insideGeofenceIds ?? [];
      const prevEnteredAt =
        existing?.enteredAtMap && typeof existing.enteredAtMap === 'object'
          ? { ...(existing.enteredAtMap as Record<string, string>) }
          : {};
      const prevDwelled = new Set(existing?.dwelledIds ?? []);

      const covering = await this.geofences.checkPoint(lat, lng);
      const coveringMap = new Map<string, CoveringGeofenceRow>(
        covering.map((gf) => [gf.id, gf]),
      );

      // Fetch metadata for any exited geofence so EXIT events carry its name/webhook
      const exitedIds = prevInside.filter((id) => !coveringMap.has(id));
      const exitedMap = new Map<string, CoveringGeofenceRow>();
      if (exitedIds.length > 0) {
        const rows = await this.prisma.geofence.findMany({
          where: { id: { in: exitedIds } },
          select: {
            id: true,
            externalId: true,
            name: true,
            tags: true,
            dwellSeconds: true,
            webhookUrl: true,
            webhookSecret: true,
          },
        });
        for (const r of rows) exitedMap.set(r.id, r);
      }

      const state = computeGeofenceTransitions({
        prevInside,
        prevEnteredAt,
        prevDwelled,
        covering,
        exitedMap,
        occurredAt,
      });

      const speedMps =
        item.speedMps !== undefined && Number.isFinite(Number(item.speedMps))
          ? Number(item.speedMps)
          : undefined;
      const heading =
        item.heading !== undefined && Number.isFinite(Number(item.heading))
          ? Number(item.heading)
          : undefined;
      const accuracyMeters =
        item.accuracyMeters !== undefined &&
        Number.isFinite(Number(item.accuracyMeters))
          ? Number(item.accuracyMeters)
          : undefined;

      const asset = await this.prisma.trackedAsset.upsert({
        where: { externalId: extId },
        create: {
          externalId: extId,
          name: item.name?.trim() || null,
          kind: item.kind?.trim() || 'vehicle',
          latitude: lat,
          longitude: lng,
          speedMps: speedMps ?? null,
          heading: heading ?? null,
          accuracyMeters: accuracyMeters ?? null,
          insideGeofenceIds: state.nextInside,
          enteredAtMap: state.nextEnteredAt,
          dwelledIds: state.nextDwelled,
          metadata: item.metadata ? (item.metadata as object) : undefined,
          lastSeenAt: occurredAt,
        },
        update: {
          ...(item.name !== undefined ? { name: item.name.trim() || null } : {}),
          ...(item.kind !== undefined ? { kind: item.kind.trim() || 'vehicle' } : {}),
          latitude: lat,
          longitude: lng,
          speedMps: speedMps ?? null,
          heading: heading ?? null,
          accuracyMeters: accuracyMeters ?? null,
          insideGeofenceIds: state.nextInside,
          enteredAtMap: state.nextEnteredAt,
          dwelledIds: state.nextDwelled,
          ...(item.metadata !== undefined
            ? { metadata: item.metadata as object }
            : {}),
          lastSeenAt: occurredAt,
        },
      });

      await this.prisma.$executeRaw`
        UPDATE "tracked_assets"
        SET "location" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        WHERE "id" = ${asset.id}
      `;

      await this.prisma.assetPosition.create({
        data: {
          assetId: asset.id,
          latitude: lat,
          longitude: lng,
          speedMps: speedMps ?? null,
          heading: heading ?? null,
          accuracyMeters: accuracyMeters ?? null,
          recordedAt: occurredAt,
        },
      });

      const recordedTransitions: RecordedTransition[] = [];
      for (const tr of state.transitions) {
        const gf = tr.geofence;
        const createdEvent = await this.prisma.geofenceEvent.create({
          data: {
            geofenceId: gf.id,
            assetId: asset.id,
            assetExternalId: extId,
            eventType: tr.eventType,
            latitude: lat,
            longitude: lng,
            webhookUrl: gf.webhookUrl,
            webhookStatus: gf.webhookUrl
              ? WebhookDeliveryStatus.PENDING
              : WebhookDeliveryStatus.NONE,
            occurredAt,
          },
        });

        if (gf.webhookUrl) {
          this.webhooks.dispatchAsync({
            eventId: createdEvent.id,
            webhookUrl: gf.webhookUrl,
            webhookSecret: gf.webhookSecret,
            eventType: tr.eventType,
            payload: {
              eventId: createdEvent.id,
              eventType: tr.eventType,
              occurredAt: occurredAt.toISOString(),
              geofence: {
                id: gf.id,
                externalId: gf.externalId,
                name: gf.name,
                tags: gf.tags,
              },
              asset: {
                externalId: extId,
                name: asset.name,
                kind: asset.kind,
                location: { latitude: lat, longitude: lng },
                speedMps: speedMps ?? null,
                heading: heading ?? null,
              },
            },
          });
        }

        const transitionDto: RecordedTransition = {
          eventId: createdEvent.id,
          geofenceId: gf.id,
          geofenceName: gf.name,
          eventType: tr.eventType,
          occurredAt: occurredAt.toISOString(),
        };
        recordedTransitions.push(transitionDto);
        this.live$.next({
          kind: 'geofence_event',
          assetExternalId: extId,
          geofenceId: gf.id,
          payload: transitionDto as unknown as Record<string, unknown>,
        });
      }

      this.live$.next({
        kind: 'position',
        assetExternalId: extId,
        payload: {
          externalId: extId,
          name: asset.name,
          kind: asset.kind,
          location: { latitude: lat, longitude: lng },
          speedMps: speedMps ?? null,
          heading: heading ?? null,
          insideGeofenceIds: state.nextInside,
          recordedAt: occurredAt.toISOString(),
        },
      });

      processed.push({
        externalId: extId,
        location: { latitude: lat, longitude: lng },
        insideGeofenceIds: state.nextInside,
        events: recordedTransitions,
      });
    }

    return processed;
  }

  async listAssets(filters?: {
    externalId?: string;
    kind?: string;
    insideGeofenceId?: string;
    limit?: number;
  }) {
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 100));
    const assets = await this.prisma.trackedAsset.findMany({
      where: {
        ...(filters?.externalId ? { externalId: filters.externalId } : {}),
        ...(filters?.kind ? { kind: filters.kind } : {}),
        ...(filters?.insideGeofenceId
          ? { insideGeofenceIds: { has: filters.insideGeofenceId } }
          : {}),
      },
      orderBy: { lastSeenAt: 'desc' },
      take: limit,
    });
    return assets.map((a) => ({
      id: a.id,
      externalId: a.externalId,
      name: a.name,
      kind: a.kind,
      location:
        a.latitude !== null && a.longitude !== null
          ? { latitude: a.latitude, longitude: a.longitude }
          : null,
      speedMps: a.speedMps,
      heading: a.heading,
      accuracyMeters: a.accuracyMeters,
      insideGeofenceIds: a.insideGeofenceIds,
      metadata: a.metadata,
      lastSeenAt: a.lastSeenAt?.toISOString() ?? null,
    }));
  }

  async getAssetHistory(
    externalId: string,
    opts?: { since?: Date; until?: Date; limit?: number },
  ) {
    const asset = await this.prisma.trackedAsset.findUnique({
      where: { externalId: externalId.trim() },
      select: { id: true, externalId: true, name: true, kind: true },
    });
    if (!asset) {
      throw PublicApiError.notFound(`Tracked asset "${externalId}" not found.`);
    }
    const limit = Math.min(1_000, Math.max(1, opts?.limit ?? 200));
    const rows = await this.prisma.assetPosition.findMany({
      where: {
        assetId: asset.id,
        ...((opts?.since || opts?.until)
          ? {
              recordedAt: {
                ...(opts.since ? { gte: opts.since } : {}),
                ...(opts.until ? { lte: opts.until } : {}),
              },
            }
          : {}),
      },
      orderBy: { recordedAt: 'desc' },
      take: limit,
    });
    return {
      asset: {
        externalId: asset.externalId,
        name: asset.name,
        kind: asset.kind,
      },
      positions: rows.map((r) => ({
        latitude: r.latitude,
        longitude: r.longitude,
        speedMps: r.speedMps,
        heading: r.heading,
        accuracyMeters: r.accuracyMeters,
        recordedAt: r.recordedAt.toISOString(),
      })),
    };
  }

  stream$(filters?: {
    assetExternalId?: string;
    geofenceId?: string;
  }): Observable<MessageEvent> {
    const events$ = this.live$.pipe(
      filter((msg) => {
        if (
          filters?.assetExternalId &&
          msg.assetExternalId !== filters.assetExternalId
        ) {
          return false;
        }
        if (filters?.geofenceId && msg.geofenceId !== filters.geofenceId) {
          return false;
        }
        return true;
      }),
      map(
        (msg): MessageEvent => ({
          type: msg.kind,
          data: msg.payload,
        }),
      ),
    );
    const heartbeat$ = interval(STREAM_HEARTBEAT_MS).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { ts: new Date().toISOString() },
        }),
      ),
    );
    return merge(events$, heartbeat$);
  }
}

/** Pure state transition helper for ENTER, EXIT and DWELL evaluation. */
export function computeGeofenceTransitions(input: {
  prevInside: readonly string[];
  prevEnteredAt: Readonly<Record<string, string>>;
  prevDwelled: ReadonlySet<string>;
  covering: readonly CoveringGeofenceRow[];
  exitedMap: ReadonlyMap<string, CoveringGeofenceRow>;
  occurredAt: Date;
}): {
  nextInside: string[];
  nextEnteredAt: Record<string, string>;
  nextDwelled: string[];
  transitions: Array<{ eventType: GeofenceEventType; geofence: CoveringGeofenceRow }>;
} {
  const prevSet = new Set(input.prevInside);
  const nextInside = input.covering.map((g) => g.id);
  const nextSet = new Set(nextInside);
  const nextEnteredAt: Record<string, string> = {};
  const nextDwelled = new Set<string>();
  const transitions: Array<{
    eventType: GeofenceEventType;
    geofence: CoveringGeofenceRow;
  }> = [];

  for (const gf of input.covering) {
    if (!prevSet.has(gf.id)) {
      nextEnteredAt[gf.id] = input.occurredAt.toISOString();
      transitions.push({ eventType: GeofenceEventType.ENTER, geofence: gf });
    } else {
      const enteredIso = input.prevEnteredAt[gf.id] ?? input.occurredAt.toISOString();
      nextEnteredAt[gf.id] = enteredIso;
      if (input.prevDwelled.has(gf.id)) {
        nextDwelled.add(gf.id);
      } else if (gf.dwellSeconds > 0) {
        const enteredMs = Date.parse(enteredIso);
        if (
          Number.isFinite(enteredMs) &&
          input.occurredAt.getTime() - enteredMs >= gf.dwellSeconds * 1000
        ) {
          nextDwelled.add(gf.id);
          transitions.push({ eventType: GeofenceEventType.DWELL, geofence: gf });
        }
      }
    }
  }

  for (const prevId of input.prevInside) {
    if (!nextSet.has(prevId)) {
      const gf = input.exitedMap.get(prevId);
      if (gf) {
        transitions.push({ eventType: GeofenceEventType.EXIT, geofence: gf });
      }
    }
  }

  return {
    nextInside,
    nextEnteredAt,
    nextDwelled: [...nextDwelled],
    transitions,
  };
}
