-- AlterTable
ALTER TABLE "countries"
  ADD COLUMN IF NOT EXISTS "region" TEXT,
  ADD COLUMN IF NOT EXISTS "boundarySource" TEXT;

-- AlterTable
ALTER TABLE "places"
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'OSM';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "places_countryId_source_idx" ON "places"("countryId", "source");

-- CreateTable
CREATE TABLE "transit_feeds" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "agencyName" TEXT,
    "feedUrl" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transit_feeds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_stops" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "stopCode" TEXT,
    "name" TEXT NOT NULL,
    "nameNormalized" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "location" geography(Point,4326) NOT NULL,

    CONSTRAINT "transit_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_routes" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "shortName" TEXT,
    "longName" TEXT NOT NULL,
    "routeType" INTEGER NOT NULL DEFAULT 3,
    "color" TEXT,
    "textColor" TEXT,

    CONSTRAINT "transit_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_trips" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "headsign" TEXT,
    "directionId" INTEGER,

    CONSTRAINT "transit_trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transit_stop_times" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "stopId" TEXT NOT NULL,
    "stopSequence" INTEGER NOT NULL,
    "arrivalSeconds" INTEGER NOT NULL,
    "departureSeconds" INTEGER NOT NULL,

    CONSTRAINT "transit_stop_times_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transit_feeds_countryId_idx" ON "transit_feeds"("countryId");
CREATE INDEX "transit_stops_countryId_idx" ON "transit_stops"("countryId");
CREATE INDEX "transit_stops_feedId_idx" ON "transit_stops"("feedId");
CREATE INDEX "transit_stops_location_gist" ON "transit_stops" USING GIST ("location");
CREATE INDEX "transit_stops_name_trgm" ON "transit_stops" USING GIN ("nameNormalized" gin_trgm_ops);
CREATE INDEX "transit_routes_countryId_idx" ON "transit_routes"("countryId");
CREATE INDEX "transit_routes_feedId_idx" ON "transit_routes"("feedId");
CREATE INDEX "transit_trips_feedId_idx" ON "transit_trips"("feedId");
CREATE INDEX "transit_trips_routeId_idx" ON "transit_trips"("routeId");
CREATE INDEX "transit_stop_times_tripId_stopSequence_idx" ON "transit_stop_times"("tripId", "stopSequence");
CREATE INDEX "transit_stop_times_stopId_departureSeconds_idx" ON "transit_stop_times"("stopId", "departureSeconds");

-- AddForeignKey
ALTER TABLE "transit_feeds" ADD CONSTRAINT "transit_feeds_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_stops" ADD CONSTRAINT "transit_stops_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "transit_feeds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_stops" ADD CONSTRAINT "transit_stops_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_routes" ADD CONSTRAINT "transit_routes_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "transit_feeds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_routes" ADD CONSTRAINT "transit_routes_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_trips" ADD CONSTRAINT "transit_trips_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "transit_feeds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_trips" ADD CONSTRAINT "transit_trips_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "transit_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_stop_times" ADD CONSTRAINT "transit_stop_times_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "transit_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transit_stop_times" ADD CONSTRAINT "transit_stop_times_stopId_fkey" FOREIGN KEY ("stopId") REFERENCES "transit_stops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
