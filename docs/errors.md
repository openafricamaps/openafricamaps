# OpenAfricaMaps Error Reference

Every error response from `/v1/*` uses a deterministic envelope:

```json
{
  "error": {
    "code": "INVALID_COORDINATES",
    "message": "Invalid coordinate \"99,999\" for parameter \"at\".",
    "field": "at",
    "requestId": "9f12c0a1-..."
  }
}
```

| HTTP | Code | Meaning | Client action |
|---:|---|---|---|
| `400` | <a id="missing_parameter"></a>`MISSING_PARAMETER` | A required query or body parameter is absent | Supply the missing `field` |
| `400` | <a id="invalid_parameter"></a>`INVALID_PARAMETER` | Value fails range, format, or enum validation | Fix the parameter value |
| `400` | <a id="invalid_coordinates"></a>`INVALID_COORDINATES` | Coordinate is not `lat,lng` or is outside WGS84 bounds | Ensure `-90<=lat<=90`, `-180<=lng<=180` |
| `400` | <a id="invalid_cursor"></a>`INVALID_CURSOR` | Pagination cursor is malformed | Restart from first page without `cursor` |
| `401` | <a id="missing_api_key"></a>`MISSING_API_KEY` | API keys are enabled and neither `Bearer` nor `?key=` was sent | Send `Authorization: Bearer <key>` |
| `401` | <a id="invalid_api_key"></a>`INVALID_API_KEY` | Presented key does not match any active key | Check secret / rotated key |
| `403` | <a id="forbidden"></a>`FORBIDDEN` | Key lacks endpoint scope (`tiles`, `styles`, etc.) or unauthorized browser `Origin` | Request expanded scope or configure `OAM_KEY_ALLOWED_ORIGINS` |
| `403` | <a id="country_not_enabled"></a>`COUNTRY_NOT_ENABLED` | Country exists in catalog but is not yet `READY` | Wait for import or enable country |
| `404` | <a id="resource_not_found"></a>`RESOURCE_NOT_FOUND` | Unknown place ID, style ID, country code, or offline pack | Check identifier |
| `422` | <a id="no_route_found"></a>`NO_ROUTE_FOUND` | OSRM could not connect requested waypoints | Snap points with `/v1/nearest` or adjust `avoid` |
| `422` | <a id="location_not_covered"></a>`LOCATION_NOT_COVERED` | Coordinate lies outside all installed `READY` countries | Install the missing country with `oam add <code>` |
| `429` | <a id="rate_limit_exceeded"></a>`RATE_LIMIT_EXCEEDED` | Key/IP quota exhausted for the 60 s window | Respect the `Retry-After` response header |
| `500` | <a id="internal_error"></a>`INTERNAL_ERROR` | Unexpected server error or fail-closed auth configuration issue | Check API logs using `requestId` |
| `503` | <a id="routing_engine_unavailable"></a>`ROUTING_ENGINE_UNAVAILABLE` | OSRM sidecar unreachable or no graph built yet | Retry with backoff; run `oam routing --wait` |
| `503` | <a id="geocoding_engine_unavailable"></a>`GEOCODING_ENGINE_UNAVAILABLE` | Geocoding backend error | Retry with backoff |
| `503` | <a id="tiles_not_ready"></a>`TILES_NOT_READY` | Basemap `basemap.pmtiles` has not been built yet | Run `oam tiles --wait` |
