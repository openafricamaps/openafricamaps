-- An import covers the whole country, or its boundaries only. The list of
-- datasets of each job goes away; jobs that asked for boundaries alone keep that
-- choice in "params", so a job still waiting does what was asked.
UPDATE "geo_jobs"
SET "params" = (COALESCE("params", '{}'::jsonb) - 'forceBoundaries') || '{"boundariesOnly": true}'::jsonb
WHERE "type" = 'IMPORT_COUNTRY'
  AND cardinality("datasets") > 0
  AND NOT EXISTS (
    SELECT 1 FROM unnest("datasets") AS d WHERE d NOT LIKE 'boundaries.%'
  );

ALTER TABLE "geo_jobs" DROP COLUMN "datasets";
