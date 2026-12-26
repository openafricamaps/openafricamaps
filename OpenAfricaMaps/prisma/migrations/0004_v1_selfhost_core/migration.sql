-- OpenAfricaMaps v1.0 Self-Hosted Core
-- 1. Add missing spatial GiST index on localities.boundary (accelerates import & reverse geocode).
-- 2. Drop non-core modules pruned for v1.0 (GTFS transit, geofencing/fleet tracking, SaaS billing columns).

CREATE INDEX IF NOT EXISTS "localities_boundary_gist"
  ON "localities" USING GIST ("boundary");

DROP TABLE IF EXISTS "geofence_events" CASCADE;
DROP TABLE IF EXISTS "asset_positions" CASCADE;
DROP TABLE IF EXISTS "tracked_assets" CASCADE;
DROP TABLE IF EXISTS "geofences" CASCADE;
DROP TYPE IF EXISTS "GeofenceEventType";
DROP TYPE IF EXISTS "WebhookDeliveryStatus";

DROP TABLE IF EXISTS "transit_stop_times" CASCADE;
DROP TABLE IF EXISTS "transit_trips" CASCADE;
DROP TABLE IF EXISTS "transit_routes" CASCADE;
DROP TABLE IF EXISTS "transit_stops" CASCADE;
DROP TABLE IF EXISTS "transit_feeds" CASCADE;

ALTER TABLE "api_keys" DROP COLUMN IF EXISTS "ownerEmail";
ALTER TABLE "api_keys" DROP COLUMN IF EXISTS "planName";
