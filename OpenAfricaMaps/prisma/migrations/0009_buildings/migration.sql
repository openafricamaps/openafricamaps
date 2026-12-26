-- Building footprints, imported on demand with `oam import-buildings`.
-- Empty by default: a country can hold millions of them.
CREATE TABLE "buildings" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "geom" geometry(MultiPolygon,4326) NOT NULL,
    "centroid" geography(Point,4326) NOT NULL,
    "areaM2" REAL NOT NULL,
    "confidence" REAL,
    "countryId" TEXT NOT NULL,
    "localityId" TEXT,
    "syncedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "buildings_geom_gist" ON "buildings" USING GIST ("geom");
CREATE INDEX "buildings_countryId_idx" ON "buildings"("countryId");
-- Without it, deleting a locality would scan the whole table.
CREATE INDEX "buildings_localityId_idx" ON "buildings"("localityId");

ALTER TABLE "buildings" ADD CONSTRAINT "buildings_countryId_fkey"
  FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_localityId_fkey"
  FOREIGN KEY ("localityId") REFERENCES "localities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
