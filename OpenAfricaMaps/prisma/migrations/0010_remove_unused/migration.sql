-- Removes what no code reads or writes any more: building footprints, the
-- parent of a locality (never filled) and three job types that could never run.
--
-- Nothing is deleted silently. If any of it holds data, the migration stops
-- before changing anything (it runs in one transaction) and says what it found.
LOCK TABLE "buildings", "localities", "geo_jobs" IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  found BIGINT;
BEGIN
  SELECT count(*) INTO found FROM "buildings";
  IF found > 0 THEN
    RAISE EXCEPTION 'Migration stopped, nothing was changed: "buildings" holds % row(s).', found
      USING HINT = 'Back up the table if you need it, empty it, then retry. See "Une migration s''arrête" in docs/wiki/Exploitation.md.';
  END IF;

  SELECT count(*) INTO found FROM "localities" WHERE "parentLocalityId" IS NOT NULL;
  IF found > 0 THEN
    RAISE EXCEPTION 'Migration stopped, nothing was changed: "localities"."parentLocalityId" is filled on % row(s).', found
      USING HINT = 'Back up the column if you need it, set it to NULL, then retry. See "Une migration s''arrête" in docs/wiki/Exploitation.md.';
  END IF;

  SELECT count(*) INTO found FROM "geo_jobs"
  WHERE "type" IN ('UPDATE_BOUNDARIES', 'REBUILD_SEARCH_INDEX', 'VALIDATE_DATA');
  IF found > 0 THEN
    RAISE EXCEPTION 'Migration stopped, nothing was changed: "geo_jobs" holds % job(s) of a removed type.', found
      USING HINT = 'Delete these jobs, then retry. See "Une migration s''arrête" in docs/wiki/Exploitation.md.';
  END IF;
END $$;

DROP TABLE "buildings";

-- Its index and foreign key go with it.
ALTER TABLE "localities" DROP COLUMN "parentLocalityId";

-- PostgreSQL cannot remove a value from an enum: the type is replaced.
ALTER TYPE "GeoJobType" RENAME TO "GeoJobType_old";
CREATE TYPE "GeoJobType" AS ENUM ('IMPORT_COUNTRY', 'REBUILD_ROUTING', 'BUILD_TILES', 'REFRESH_TRAFFIC');
ALTER TABLE "geo_jobs" ALTER COLUMN "type" TYPE "GeoJobType" USING ("type"::text::"GeoJobType");
DROP TYPE "GeoJobType_old";
