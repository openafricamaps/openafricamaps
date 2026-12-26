-- Re-applies segment speeds to the routing datasets in service, without
-- extracting the road network again.
ALTER TYPE "GeoJobType" ADD VALUE IF NOT EXISTS 'REFRESH_TRAFFIC';
