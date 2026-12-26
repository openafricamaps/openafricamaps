-- Expression indexes for the search paths that still scanned whole tables.
-- Each expression must stay identical to the one written in the query.

-- Free text on addresses, accent- and case-insensitive (GET /v1/places?q=, GET /v1/search).
CREATE INDEX IF NOT EXISTS "places_address_trgm"
  ON "places" USING GIN (lower(immutable_unaccent("address")) gin_trgm_ops);

-- Place type, e.g. "pharmacy" in "amenity=pharmacy".
CREATE INDEX IF NOT EXISTS "places_osm_value_idx"
  ON "places" (split_part("osmKey", '=', 2));

-- Names typed without spaces: "kalabancoura" finds "Kalaban Coura".
CREATE INDEX IF NOT EXISTS "geo_names_collapsed_trgm"
  ON "geo_names" USING GIN (regexp_replace("nameNormalized", '[^a-z0-9]', '', 'g') gin_trgm_ops);

-- Expression indexes have no statistics until the table is analyzed.
ANALYZE "places";
ANALYZE "geo_names";
