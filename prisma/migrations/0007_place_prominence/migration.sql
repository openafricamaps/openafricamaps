-- How well a place works as a landmark ("turn right after …"), 0 to 100.
--
-- A generated column rather than a value written by each importer: OSM,
-- Overture and custom places share one definition, and existing rows get their
-- score without a re-import. To change the weights, replace the function and
-- re-create the column in a new migration.
CREATE OR REPLACE FUNCTION place_prominence(osm_key TEXT, tags JSONB)
RETURNS REAL
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT LEAST(100, (
    CASE
      -- Seen from afar and known by everyone in the area.
      WHEN osm_key IN ('aeroway=aerodrome', 'aeroway=terminal', 'leisure=stadium',
                       'historic=monument', 'amenity=hospital', 'amenity=marketplace')
        THEN 40
      WHEN osm_key IN ('amenity=university', 'amenity=bus_station', 'amenity=townhall',
                       'amenity=place_of_worship', 'amenity=fuel', 'tourism=museum',
                       'tourism=attraction')
        THEN 30
      -- Signposted on the street.
      WHEN osm_key IN ('amenity=pharmacy', 'amenity=bank', 'amenity=police',
                       'amenity=post_office', 'amenity=school', 'amenity=clinic',
                       'amenity=college', 'shop=supermarket', 'tourism=hotel')
        THEN 20
      ELSE 5
    END
    + CASE WHEN tags ? 'wikidata' OR tags ? 'wikipedia' THEN 30 ELSE 0 END
    + CASE WHEN tags ? 'brand' THEN 10 ELSE 0 END
  ))::real
$$;

ALTER TABLE "places"
  ADD COLUMN "prominenceScore" REAL NOT NULL
  GENERATED ALWAYS AS (place_prominence("osmKey", "tags")) STORED;
