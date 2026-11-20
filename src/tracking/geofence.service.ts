import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { GeofenceEventType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PublicApiError, PublicErrorCode } from '../public-api/public-api.errors';
import {
  normalizeGeofenceGeometry,
  validateWebhookUrl,
  type GeoJsonMultiPolygon,
} from './geofence.geometry';

export interface GeofenceDto {
  readonly id: string;
  readonly externalId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly tags: string[];
  readonly active: boolean;
  readonly dwellSeconds: number;
  readonly webhookUrl: string | null;
  readonly hasWebhookSecret: boolean;
  readonly areaSqm: number | null;
  readonly centroid: { latitude: number; longitude: number } | null;
  readonly geometry: GeoJsonMultiPolygon;
  readonly metadata: Record<string, unknown> | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateGeofenceInput {
  externalId?: string | null;
  name: string;
  description?: string | null;
  tags?: string[];
  active?: boolean;
  dwellSeconds?: number;
  webhookUrl?: string | null;
  webhookSecret?: string | null;
  metadata?: Record<string, unknown> | null;
  geometry: unknown;
}

export interface UpdateGeofenceInput {
  name?: string;
  description?: string | null;
  tags?: string[];
  active?: boolean;
  dwellSeconds?: number;
  webhookUrl?: string | null;
  webhookSecret?: string | null;
  metadata?: Record<string, unknown> | null;
  geometry?: unknown;
}

export interface CoveringGeofenceRow {
  readonly id: string;
  readonly externalId: string | null;
  readonly name: string;
  readonly tags: string[];
  readonly dwellSeconds: number;
  readonly webhookUrl: string | null;
  readonly webhookSecret: string | null;
}

interface GeofenceSqlRow {
  id: string;
  externalId: string | null;
  name: string;
  description: string | null;
  tags: string[];
  active: boolean;
  dwellSeconds: number;
  webhookUrl: string | null;
  hasWebhookSecret: boolean;
  areaSqm: number | null;
  centroidLat: number | null;
  centroidLng: number | null;
  geomJson: string;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class GeofenceService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateGeofenceInput): Promise<GeofenceDto> {
    const name = input.name?.trim();
    if (!name) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Geofence "name" is required.',
        'name',
      );
    }
    const multiPolygon = normalizeGeofenceGeometry(input.geometry);
    const webhookUrl = input.webhookUrl?.trim() || null;
    if (webhookUrl) {
      validateWebhookUrl(webhookUrl);
    }
    const dwellSeconds = normalizeDwell(input.dwellSeconds);
    const tags = normalizeTags(input.tags);
    const externalId = input.externalId?.trim() || null;
    const webhookSecret = input.webhookSecret?.trim() || null;
    const active = input.active !== false;
    const metadataJson =
      input.metadata && typeof input.metadata === 'object'
        ? JSON.stringify(input.metadata)
        : null;
    const id = `gf_${randomUUID().replace(/-/g, '').slice(0, 20)}`;

    try {
      await this.prisma.$executeRaw`
        INSERT INTO "geofences" (
          "id", "externalId", "name", "description", "tags", "active",
          "dwellSeconds", "webhookUrl", "webhookSecret", "metadata", "geom",
          "createdAt", "updatedAt"
        )
        VALUES (
          ${id},
          ${externalId},
          ${name},
          ${input.description?.trim() || null},
          ${tags}::text[],
          ${active},
          ${dwellSeconds},
          ${webhookUrl},
          ${webhookSecret},
          ${metadataJson}::jsonb,
          ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(multiPolygon)}), 4326))),
          NOW(),
          NOW()
        )
      `;
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.toLowerCase().includes('unique')
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          `Geofence externalId "${externalId}" already exists.`,
          'externalId',
        );
      }
      throw err;
    }

    return this.findOne(id);
  }

  async list(filters?: {
    active?: boolean;
    tag?: string;
    bbox?: readonly [number, number, number, number];
    limit?: number;
  }): Promise<GeofenceDto[]> {
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 100));
    const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];
    if (filters?.active !== undefined) {
      conditions.push(Prisma.sql`"active" = ${filters.active}`);
    }
    if (filters?.tag) {
      conditions.push(Prisma.sql`${filters.tag} = ANY("tags")`);
    }
    if (filters?.bbox) {
      const [w, s, e, n] = filters.bbox;
      conditions.push(
        Prisma.sql`ST_Intersects("geom", ST_MakeEnvelope(${w}, ${s}, ${e}, ${n}, 4326))`,
      );
    }
    const whereSql = Prisma.join(conditions, ' AND ');
    const rows = await this.prisma.$queryRaw<GeofenceSqlRow[]>`
      SELECT
        "id",
        "externalId",
        "name",
        "description",
        "tags",
        "active",
        "dwellSeconds",
        "webhookUrl",
        ("webhookSecret" IS NOT NULL AND "webhookSecret" <> '') AS "hasWebhookSecret",
        ST_Area("geom"::geography) AS "areaSqm",
        ST_Y(ST_PointOnSurface("geom")) AS "centroidLat",
        ST_X(ST_PointOnSurface("geom")) AS "centroidLng",
        ST_AsGeoJSON("geom") AS "geomJson",
        "metadata",
        "createdAt",
        "updatedAt"
      FROM "geofences"
      WHERE ${whereSql}
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `;
    return rows.map(toGeofenceDto);
  }

  async findOne(idOrExternalId: string): Promise<GeofenceDto> {
    const clean = idOrExternalId.trim();
    const rows = await this.prisma.$queryRaw<GeofenceSqlRow[]>`
      SELECT
        "id",
        "externalId",
        "name",
        "description",
        "tags",
        "active",
        "dwellSeconds",
        "webhookUrl",
        ("webhookSecret" IS NOT NULL AND "webhookSecret" <> '') AS "hasWebhookSecret",
        ST_Area("geom"::geography) AS "areaSqm",
        ST_Y(ST_PointOnSurface("geom")) AS "centroidLat",
        ST_X(ST_PointOnSurface("geom")) AS "centroidLng",
        ST_AsGeoJSON("geom") AS "geomJson",
        "metadata",
        "createdAt",
        "updatedAt"
      FROM "geofences"
      WHERE "id" = ${clean} OR "externalId" = ${clean}
      LIMIT 1
    `;
    if (!rows[0]) {
      throw PublicApiError.notFound(`Geofence "${idOrExternalId}" not found.`);
    }
    return toGeofenceDto(rows[0]);
  }

  async update(
    idOrExternalId: string,
    input: UpdateGeofenceInput,
  ): Promise<GeofenceDto> {
    const existing = await this.findOne(idOrExternalId);
    const sets: Prisma.Sql[] = [Prisma.sql`"updatedAt" = NOW()`];

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_PARAMETER,
          'Geofence "name" cannot be empty.',
          'name',
        );
      }
      sets.push(Prisma.sql`"name" = ${name}`);
    }
    if (input.description !== undefined) {
      sets.push(Prisma.sql`"description" = ${input.description?.trim() || null}`);
    }
    if (input.tags !== undefined) {
      sets.push(Prisma.sql`"tags" = ${normalizeTags(input.tags)}::text[]`);
    }
    if (input.active !== undefined) {
      sets.push(Prisma.sql`"active" = ${Boolean(input.active)}`);
    }
    if (input.dwellSeconds !== undefined) {
      sets.push(
        Prisma.sql`"dwellSeconds" = ${normalizeDwell(input.dwellSeconds)}`,
      );
    }
    if (input.webhookUrl !== undefined) {
      const url = input.webhookUrl?.trim() || null;
      if (url) validateWebhookUrl(url);
      sets.push(Prisma.sql`"webhookUrl" = ${url}`);
    }
    if (input.webhookSecret !== undefined) {
      sets.push(
        Prisma.sql`"webhookSecret" = ${input.webhookSecret?.trim() || null}`,
      );
    }
    if (input.metadata !== undefined) {
      const metadataJson =
        input.metadata && typeof input.metadata === 'object'
          ? JSON.stringify(input.metadata)
          : null;
      sets.push(Prisma.sql`"metadata" = ${metadataJson}::jsonb`);
    }
    if (input.geometry !== undefined) {
      const multiPolygon = normalizeGeofenceGeometry(input.geometry);
      sets.push(
        Prisma.sql`"geom" = ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(multiPolygon)}), 4326)))`,
      );
    }

    const setSql = Prisma.join(sets, ', ');
    await this.prisma.$executeRaw`
      UPDATE "geofences"
      SET ${setSql}
      WHERE "id" = ${existing.id}
    `;
    return this.findOne(existing.id);
  }

  async remove(idOrExternalId: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.findOne(idOrExternalId);
    await this.prisma.geofence.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async checkPoint(
    latitude: number,
    longitude: number,
    tags?: string[],
  ): Promise<CoveringGeofenceRow[]> {
    const tagList = normalizeTags(tags);
    if (tagList.length > 0) {
      return this.prisma.$queryRaw<CoveringGeofenceRow[]>`
        SELECT "id", "externalId", "name", "tags", "dwellSeconds", "webhookUrl", "webhookSecret"
        FROM "geofences"
        WHERE "active" = TRUE
          AND "tags" && ${tagList}::text[]
          AND ST_Covers("geom", ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326))
        ORDER BY "name" ASC
      `;
    }
    return this.prisma.$queryRaw<CoveringGeofenceRow[]>`
      SELECT "id", "externalId", "name", "tags", "dwellSeconds", "webhookUrl", "webhookSecret"
      FROM "geofences"
      WHERE "active" = TRUE
        AND ST_Covers("geom", ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326))
      ORDER BY "name" ASC
    `;
  }

  async listEvents(filters?: {
    geofenceId?: string;
    assetExternalId?: string;
    eventType?: GeofenceEventType;
    limit?: number;
  }) {
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 50));
    const events = await this.prisma.geofenceEvent.findMany({
      where: {
        ...(filters?.geofenceId ? { geofenceId: filters.geofenceId } : {}),
        ...(filters?.assetExternalId
          ? { assetExternalId: filters.assetExternalId }
          : {}),
        ...(filters?.eventType ? { eventType: filters.eventType } : {}),
      },
      include: {
        geofence: { select: { id: true, name: true, externalId: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
    return events.map((ev) => ({
      id: ev.id,
      geofenceId: ev.geofenceId,
      geofenceName: ev.geofence.name,
      geofenceExternalId: ev.geofence.externalId,
      assetExternalId: ev.assetExternalId,
      eventType: ev.eventType,
      location: { latitude: ev.latitude, longitude: ev.longitude },
      webhookStatus: ev.webhookStatus,
      webhookHttpStatus: ev.webhookHttpStatus,
      webhookError: ev.webhookError,
      webhookAttempts: ev.webhookAttempts,
      occurredAt: ev.occurredAt.toISOString(),
    }));
  }
}

function normalizeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  const clean = new Set<string>();
  for (const tag of tags) {
    const trimmed = String(tag ?? '').trim();
    if (trimmed) clean.add(trimmed);
  }
  return [...clean].slice(0, 20);
}

function normalizeDwell(raw: number | undefined): number {
  if (raw === undefined) return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 86_400) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "dwellSeconds" must be between 0 and 86400.',
      'dwellSeconds',
    );
  }
  return Math.round(n);
}

function toGeofenceDto(row: GeofenceSqlRow): GeofenceDto {
  return {
    id: row.id,
    externalId: row.externalId,
    name: row.name,
    description: row.description,
    tags: row.tags ?? [],
    active: row.active,
    dwellSeconds: row.dwellSeconds,
    webhookUrl: row.webhookUrl,
    hasWebhookSecret: Boolean(row.hasWebhookSecret),
    areaSqm: row.areaSqm !== null ? Math.round(Number(row.areaSqm)) : null,
    centroid:
      row.centroidLat !== null && row.centroidLng !== null
        ? {
            latitude: Number(row.centroidLat),
            longitude: Number(row.centroidLng),
          }
        : null,
    geometry: JSON.parse(row.geomJson) as GeoJsonMultiPolygon,
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}
