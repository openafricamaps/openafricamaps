-- CreateEnum (idempotent)
DO $$ BEGIN
    CREATE TYPE "ApiKeyKind" AS ENUM ('SECRET', 'PUBLIC');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "GeofenceEventType" AS ENUM ('ENTER', 'EXIT', 'DWELL');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('NONE', 'PENDING', 'DELIVERED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "api_keys" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "kind" "ApiKeyKind" NOT NULL DEFAULT 'SECRET',
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allowedOrigins" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rpm" INTEGER NOT NULL DEFAULT 600,
    "dailyQuota" INTEGER,
    "ownerEmail" TEXT,
    "planName" TEXT NOT NULL DEFAULT 'free',
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "api_key_usage_daily" (
    "id" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "units" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "routeCounts" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "api_key_usage_daily_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "geofences" (
    "id" TEXT NOT NULL,
    "externalId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "dwellSeconds" INTEGER NOT NULL DEFAULT 0,
    "webhookUrl" TEXT,
    "webhookSecret" TEXT,
    "metadata" JSONB,
    "geom" geometry(MultiPolygon,4326) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "geofences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "tracked_assets" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'vehicle',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "speedMps" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "accuracyMeters" DOUBLE PRECISION,
    "location" geography(Point,4326),
    "insideGeofenceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "enteredAtMap" JSONB,
    "dwelledIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB,
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracked_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "asset_positions" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "speedMps" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "accuracyMeters" DOUBLE PRECISION,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_positions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "geofence_events" (
    "id" TEXT NOT NULL,
    "geofenceId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "assetExternalId" TEXT NOT NULL,
    "eventType" "GeofenceEventType" NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "webhookUrl" TEXT,
    "webhookStatus" "WebhookDeliveryStatus" NOT NULL DEFAULT 'NONE',
    "webhookHttpStatus" INTEGER,
    "webhookError" TEXT,
    "webhookAttempts" INTEGER NOT NULL DEFAULT 0,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geofence_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "api_keys_keyHash_key" ON "api_keys"("keyHash");
CREATE INDEX IF NOT EXISTS "api_keys_revokedAt_idx" ON "api_keys"("revokedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "api_key_usage_daily_apiKeyId_date_key" ON "api_key_usage_daily"("apiKeyId", "date");
CREATE INDEX IF NOT EXISTS "api_key_usage_daily_date_idx" ON "api_key_usage_daily"("date");

CREATE UNIQUE INDEX IF NOT EXISTS "geofences_externalId_key" ON "geofences"("externalId");
CREATE INDEX IF NOT EXISTS "geofences_active_idx" ON "geofences"("active");
CREATE INDEX IF NOT EXISTS "geofences_geom_gist" ON "geofences" USING GIST ("geom");

CREATE UNIQUE INDEX IF NOT EXISTS "tracked_assets_externalId_key" ON "tracked_assets"("externalId");
CREATE INDEX IF NOT EXISTS "tracked_assets_lastSeenAt_idx" ON "tracked_assets"("lastSeenAt");
CREATE INDEX IF NOT EXISTS "tracked_assets_location_gist" ON "tracked_assets" USING GIST ("location");

CREATE INDEX IF NOT EXISTS "asset_positions_assetId_recordedAt_idx" ON "asset_positions"("assetId", "recordedAt" DESC);

CREATE INDEX IF NOT EXISTS "geofence_events_geofenceId_occurredAt_idx" ON "geofence_events"("geofenceId", "occurredAt" DESC);
CREATE INDEX IF NOT EXISTS "geofence_events_assetId_occurredAt_idx" ON "geofence_events"("assetId", "occurredAt" DESC);
CREATE INDEX IF NOT EXISTS "geofence_events_occurredAt_idx" ON "geofence_events"("occurredAt" DESC);

-- AddForeignKey (idempotent)
DO $$ BEGIN
    ALTER TABLE "api_key_usage_daily" ADD CONSTRAINT "api_key_usage_daily_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "api_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "asset_positions" ADD CONSTRAINT "asset_positions_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "tracked_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "geofence_events" ADD CONSTRAINT "geofence_events_geofenceId_fkey" FOREIGN KEY ("geofenceId") REFERENCES "geofences"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "geofence_events" ADD CONSTRAINT "geofence_events_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "tracked_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
