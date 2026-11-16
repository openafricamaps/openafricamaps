-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "ltree";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- CreateEnum
CREATE TYPE "CountryStatus" AS ENUM ('PENDING', 'READY', 'DISABLED');

-- CreateEnum
CREATE TYPE "LocalityKind" AS ENUM ('CITY', 'TOWN', 'VILLAGE', 'SUBURB', 'NEIGHBOURHOOD', 'HAMLET', 'QUARTER');

-- CreateEnum
CREATE TYPE "GeoEntityType" AS ENUM ('COUNTRY', 'ADMIN_AREA', 'LOCALITY');

-- CreateEnum
CREATE TYPE "GeoNameKind" AS ENUM ('OFFICIAL', 'COMMON', 'ALIAS', 'ABBREVIATION', 'HISTORICAL', 'EXONYM');

-- CreateEnum
CREATE TYPE "GeoResolutionSource" AS ENUM ('POLYGON', 'AREA_ONLY', 'NEAREST');

-- CreateEnum
CREATE TYPE "GeoJobType" AS ENUM ('IMPORT_COUNTRY', 'UPDATE_BOUNDARIES', 'REBUILD_SEARCH_INDEX', 'VALIDATE_DATA', 'REBUILD_ROUTING', 'BUILD_TILES');

-- CreateEnum
CREATE TYPE "GeoJobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "countries" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "iso3" TEXT,
    "timezone" TEXT,
    "defaultLocale" TEXT,
    "status" "CountryStatus" NOT NULL DEFAULT 'PENDING',
    "bbox" geometry(Polygon,4326),
    "centroid" geography(Point,4326),
    "defaultZoom" INTEGER,
    "boundary" geometry(MultiPolygon,4326),
    "osmRegion" TEXT,
    "updateSchedule" TEXT,
    "osmDataTimestamp" TIMESTAMP(3),
    "lastImportedAt" TIMESTAMP(3),
    "osmCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_level_labels" (
    "countryId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "nameSingular" TEXT NOT NULL,
    "namePlural" TEXT NOT NULL,

    CONSTRAINT "admin_level_labels_pkey" PRIMARY KEY ("countryId","level")
);

-- CreateTable
CREATE TABLE "admin_area" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "parentId" TEXT,
    "level" INTEGER NOT NULL,
    "localType" TEXT,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "path" ltree NOT NULL,
    "code" TEXT,
    "boundary" geometry(MultiPolygon,4326),
    "centroid" geography(Point,4326),
    "areaKm2" DOUBLE PRECISION,
    "population" INTEGER,
    "source" TEXT NOT NULL,
    "sourceRef" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_area_parts" (
    "id" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "geom" geometry(Polygon,4326) NOT NULL,

    CONSTRAINT "admin_area_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "localities" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "adminAreaId" TEXT,
    "parentLocalityId" TEXT,
    "kind" "LocalityKind" NOT NULL,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "center" geography(Point,4326) NOT NULL,
    "boundary" geometry(MultiPolygon,4326),
    "population" INTEGER,
    "source" TEXT NOT NULL,
    "sourceRef" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "localities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo_names" (
    "id" TEXT NOT NULL,
    "entityType" "GeoEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "lang" TEXT NOT NULL DEFAULT 'und',
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "kind" "GeoNameKind" NOT NULL DEFAULT 'COMMON',
    "isPreferred" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geo_names_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "places" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "categoryId" TEXT,
    "osmKey" TEXT,
    "location" geography(Point,4326) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "openingHours" TEXT,
    "tags" JSONB NOT NULL DEFAULT '{}',
    "countryId" TEXT NOT NULL,
    "adminAreaId" TEXT,
    "localityId" TEXT,
    "geoResolutionSource" "GeoResolutionSource",
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "streets" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "roadClass" TEXT NOT NULL,
    "geom" geometry(MultiLineString,4326) NOT NULL,
    "lengthM" DOUBLE PRECISION NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "streets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo_jobs" (
    "id" TEXT NOT NULL,
    "type" "GeoJobType" NOT NULL,
    "countryId" TEXT,
    "status" "GeoJobStatus" NOT NULL DEFAULT 'PENDING',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "currentStep" TEXT,
    "steps" JSONB,
    "stats" JSONB,
    "datasets" TEXT[],
    "logs" JSONB,
    "params" JSONB,
    "error" TEXT,
    "trigger" TEXT NOT NULL DEFAULT 'api',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "geo_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "countries_code_key" ON "countries"("code");

-- CreateIndex
CREATE UNIQUE INDEX "countries_iso3_key" ON "countries"("iso3");

-- CreateIndex
CREATE INDEX "admin_area_parentId_idx" ON "admin_area"("parentId");

-- CreateIndex
CREATE INDEX "admin_area_countryId_level_idx" ON "admin_area"("countryId", "level");

-- CreateIndex
CREATE INDEX "admin_area_path_gist" ON "admin_area" USING GIST ("path");

-- CreateIndex
CREATE INDEX "admin_area_boundary_gist" ON "admin_area" USING GIST ("boundary");

-- CreateIndex
CREATE INDEX "admin_area_name_trgm" ON "admin_area" USING GIN ("nameNormalized" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "admin_area_countryId_slug_key" ON "admin_area"("countryId", "slug");

-- CreateIndex
CREATE INDEX "admin_area_parts_areaId_idx" ON "admin_area_parts"("areaId");

-- CreateIndex
CREATE INDEX "admin_area_parts_geom_gist" ON "admin_area_parts" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "localities_countryId_kind_idx" ON "localities"("countryId", "kind");

-- CreateIndex
CREATE INDEX "localities_adminAreaId_idx" ON "localities"("adminAreaId");

-- CreateIndex
CREATE INDEX "localities_parentLocalityId_idx" ON "localities"("parentLocalityId");

-- CreateIndex
CREATE INDEX "localities_center_gist" ON "localities" USING GIST ("center");

-- CreateIndex
CREATE INDEX "localities_name_trgm" ON "localities" USING GIN ("nameNormalized" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "localities_countryId_slug_key" ON "localities"("countryId", "slug");

-- CreateIndex
CREATE INDEX "geo_names_entityType_entityId_idx" ON "geo_names"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "geo_names_name_trgm" ON "geo_names" USING GIN ("nameNormalized" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "geo_names_entityType_entityId_lang_name_key" ON "geo_names"("entityType", "entityId", "lang", "name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "places_countryId_categoryId_idx" ON "places"("countryId", "categoryId");

-- CreateIndex
CREATE INDEX "places_countryId_syncedAt_idx" ON "places"("countryId", "syncedAt");

-- CreateIndex
CREATE INDEX "places_osmKey_idx" ON "places"("osmKey");

-- CreateIndex
CREATE INDEX "places_adminAreaId_idx" ON "places"("adminAreaId");

-- CreateIndex
CREATE INDEX "places_localityId_idx" ON "places"("localityId");

-- CreateIndex
CREATE INDEX "places_location_gist_idx" ON "places" USING GIST ("location");

-- CreateIndex
CREATE INDEX "places_name_trgm" ON "places" USING GIN ("nameNormalized" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "streets_countryId_syncedAt_idx" ON "streets"("countryId", "syncedAt");

-- CreateIndex
CREATE INDEX "streets_geom_gist" ON "streets" USING GIST ("geom");

-- CreateIndex
CREATE INDEX "streets_name_trgm" ON "streets" USING GIN ("nameNormalized" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "geo_jobs_status_createdAt_idx" ON "geo_jobs"("status", "createdAt");

-- CreateIndex
CREATE INDEX "geo_jobs_countryId_type_idx" ON "geo_jobs"("countryId", "type");

-- CreateIndex
CREATE INDEX "geo_jobs_countryId_status_idx" ON "geo_jobs"("countryId", "status");

-- AddForeignKey
ALTER TABLE "admin_level_labels" ADD CONSTRAINT "admin_level_labels_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_area" ADD CONSTRAINT "admin_area_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_area" ADD CONSTRAINT "admin_area_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "admin_area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_area_parts" ADD CONSTRAINT "admin_area_parts_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "admin_area"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "localities" ADD CONSTRAINT "localities_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "localities" ADD CONSTRAINT "localities_adminAreaId_fkey" FOREIGN KEY ("adminAreaId") REFERENCES "admin_area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "localities" ADD CONSTRAINT "localities_parentLocalityId_fkey" FOREIGN KEY ("parentLocalityId") REFERENCES "localities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "places" ADD CONSTRAINT "places_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "places" ADD CONSTRAINT "places_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "places" ADD CONSTRAINT "places_adminAreaId_fkey" FOREIGN KEY ("adminAreaId") REFERENCES "admin_area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "places" ADD CONSTRAINT "places_localityId_fkey" FOREIGN KEY ("localityId") REFERENCES "localities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "streets" ADD CONSTRAINT "streets_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo_jobs" ADD CONSTRAINT "geo_jobs_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────
-- Objects Prisma does not model
-- ─────────────────────────────────────────────────────────────────────────────

-- IMMUTABLE variant of unaccent(), usable in expressions and indexes.
-- REINDEX if the unaccent dictionary changes.
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$ SELECT public.unaccent('public.unaccent', $1) $$;

-- Size of one tile pixel in degrees at zoom z (512-px tiles).
CREATE OR REPLACE FUNCTION public.tile_pixel_degrees(z integer)
RETURNS double precision LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT 360.0 / (2 ^ z) / 512
$$;

-- Administrative boundaries as vector tiles (Martin source "admin_area"),
-- simplified at low zooms.
CREATE OR REPLACE FUNCTION public.admin_area_tiles(z integer, x integer, y integer)
RETURNS bytea LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT ST_AsMVT(t, 'admin_area', 4096, 'geom') FROM (
    SELECT ST_AsMVTGeom(
             ST_Transform(
               CASE WHEN z < 12 THEN ST_Simplify(a.boundary, public.tile_pixel_degrees(z) / 2)
                    ELSE a.boundary END, 3857),
             ST_TileEnvelope(z, x, y), 4096, 64, true) AS geom,
           a.name, a.level, a."localType", a.code
      FROM public.admin_area a
      JOIN public.countries c ON c.id = a."countryId" AND c.status = 'READY'
     WHERE a.boundary && ST_Transform(ST_TileEnvelope(z, x, y, margin => 64.0 / 4096), 4326)
       AND (a.level = 1 OR (a.level = 2 AND z >= 7) OR (a.level >= 3 AND z >= 9))
  ) t
  WHERE t.geom IS NOT NULL
$$;

-- Label point of each administrative area (Martin source "admin_area_labels").
CREATE VIEW admin_area_label_points AS
SELECT a.id, a."countryId", a.name, a.level, a."localType", a.code,
       ST_PointOnSurface(a.boundary) AS point
  FROM admin_area a
  JOIN countries c ON c.id = a."countryId" AND c.status = 'READY'
 WHERE a.boundary IS NOT NULL;
