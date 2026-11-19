# Production Deployment & CDN Caching Guide

## 1. TLS & Reverse Proxy with Caddy
Start the production compose override:

```bash
OAM_DOMAIN=maps.yourdomain.org OAM_TLS_EMAIL=ops@yourdomain.org \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

`docker/Caddyfile` automatically:
- Provisions Let's Encrypt HTTPS certificates + HTTP/3 + zstd/gzip compression.
- Forwards `X-Real-IP` (make sure `TRUST_PROXY=1` is set on the `api` container).
- Sets `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` on vector tiles, styles, static SVG maps, offline PMTiles packs, and bundled Noto fonts/sprites.

## 2. Cloudflare / BunnyCDN / Fastly Cache Rules
When fronting OpenAfricaMaps with a CDN:
- Enable **Range header pass-through** and caching for `GET /v1/tiles/basemap.pmtiles` and `GET /v1/offline/packs/*/download` so mobile clients and `pmtiles` JS range-readers hit edge POPs directly (`206 Partial Content`, `ETag` revalidation).
- Cache `/v1/tiles/basemap/*`, `/v1/tiles/admin/*`, `/v1/maps/static*`, and `/static/maps/*` at the edge. Both vector tile endpoints emit strong `ETag`s and respond `304 Not Modified` on revalidation.
- **Do not cache** `/v1/directions`, `/v1/optimize`, `/v1/geocode*`, `/v1/places*`, or `/metrics` with shared public TTL if using per-key quotas.

## 3. Scoped Browser vs Server API Keys
Separate server keys from browser/mobile keys:
- `OAM_API_KEYS`: server-side full-access secrets (`Authorization: Bearer ...`).
- `OAM_PUBLIC_KEYS`: keys embedded in web/mobile apps, restricted automatically to `tiles,styles,geocode,places` scopes and enforced against `OAM_KEY_ALLOWED_ORIGINS` (`Origin`/`Referer` hostnames + `*.domain` wildcards).
- `OAM_API_KEYS_FILE`: JSON file hot-reloaded on `mtimeMs` changes (every 15 s) for zero-downtime key rotation.

## 4. Regional Routing Shards & Valhalla Sidecar
- Set `OAM_ROUTING_SHARDS=regional` to build separate per-region OSRM graphs (`north`, `west`, `central`, `east`, `southern`) instead of a single continent-wide graph — cutting RAM requirements per server by 3–5x.
- Enable the optional Valhalla sidecar with `--profile valhalla` + `OAM_ROUTING_ENGINE=valhalla` (or `auto`) for native polygon isochrones and multimodal costing.
- Scrape `/metrics` in Prometheus (optionally secured by `OAM_METRICS_TOKEN`). Set `LOG_FORMAT=json` for ELK/Loki/Vector log ingestion.
