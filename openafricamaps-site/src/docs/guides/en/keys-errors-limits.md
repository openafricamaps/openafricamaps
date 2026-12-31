# Keys, errors and limits

> What to know before you put an app online.

## Send your key

```bash
curl -H "Authorization: Bearer $OAM_KEY" "https://maps.example.org/v1/places/categories"
```

The `?key=…` form is accepted only for Maps, because a browser cannot always add a header to an image. It is refused elsewhere: an address often ends up in logs.

## Choose the type of key

| Type | Where | Rights at first |
| :--- | :--- | :--- |
| **Secret** | On your servers, never in an app | All |
| **Public** | In a web page or a mobile app | `tiles`, `styles`, `geocode`, `places` |

So a public key does not compute routes, unless you give it the `routing` right. In the [administration](/docs/admin), you also choose the allowed sites, the limit per minute, the quota per day and the end date.

Anyone can read a key placed in a mobile app. Give it only the rights it needs, and a limit.

| Right | What it opens |
| :--- | :--- |
| `styles`, `tiles` | [Map Tiles](/docs/map-tiles), [Static Maps](/docs/static-maps) |
| `offline` | [Offline Maps](/docs/offline-maps) |
| `routing` | The whole Routes family |
| `places` | [Places](/docs/places) |
| `geocode` | [Geocoding](/docs/geocoding), [Address Validation](/docs/address-validation), autocomplete and the whole Regions family |

## Stay within the limits

Each key has 600 units per minute, unless the administrator chose otherwise.

| Cost | Requests |
| ---: | :--- |
| 1 | All the others |
| 5 | Matrix, round for one courier, isochrone, map picture, counting places, address validation, geofencing |
| 25 | Rounds for several couriers, addresses and positions in batches |

The headers `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` tell you where you stand. Beyond the limit, the answer is `429`, with the number of seconds to wait in `Retry-After`. The SDKs wait and try again twice.

## Read an error

```json
{
  "error": {
    "code": "INVALID_COORDINATES",
    "message": "…",
    "field": "at",
    "requestId": "req_9f12c0a1"
  }
}
```

Test the `code`, its meaning does not change. The `message` may be reworded.

```ts
import { OamApiError } from '@openafricamaps/sdk';

try {
  await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98] });
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.field, error.requestId);
}
```

```dart
try {
  await oam.directions(from: start, to: end);
} on OamApiException catch (error) {
  print('${error.code} ${error.field} ${error.requestId}');
}
```

| HTTP | Code | What happens | What to do |
| ---: | :--- | :--- | :--- |
| 400 | `MISSING_PARAMETER` | A required parameter is missing | Add `field` |
| 400 | `INVALID_PARAMETER` | Forbidden or badly written value | Fix `field` |
| 400 | `INVALID_COORDINATES` | Impossible position | Check the order: latitude, longitude |
| 400 | `INVALID_CURSOR` | Unreadable next page | Start again from the first page |
| 401 | `MISSING_API_KEY` | No key | Add the `Authorization` header |
| 401 | `INVALID_API_KEY` | Unknown, removed or expired key | Check the key |
| 403 | `FORBIDDEN` | Missing right, or site not allowed | Change the rights of the key |
| 403 | `COUNTRY_NOT_ENABLED` | Known country, but not installed | Install it |
| 403 | `FEATURE_DISABLED` | Feature turned off by the administrator | Hide it, based on `/v1/capabilities` |
| 404 | `RESOURCE_NOT_FOUND` | Place, style, country or area not found | Check the identifier |
| 422 | `NO_ROUTE_FOUND` | No path between these points | Move the points closer to a road with [Roads](/docs/roads#nearest) |
| 422 | `LOCATION_NOT_COVERED` | Point outside the installed countries | Install the country |
| 429 | `RATE_LIMIT_EXCEEDED` | Limit exceeded | Wait for `Retry-After` |
| 500 | `INTERNAL_ERROR` | Server error | Give `requestId` to the administrator |
| 503 | `ROUTING_ENGINE_UNAVAILABLE` | Routing is stopped | Try again later |
| 503 | `GEOCODING_ENGINE_UNAVAILABLE` | Address search is stopped | Try again later |
| 503 | `TILES_NOT_READY` | Map not prepared yet | Wait for the end of the installation |

## Read a long list

A list gives 20 results by default and 100 at most. For places, send `meta.nextCursor` back in `cursor` as long as it exists.

```ts
let cursor: string | undefined;
do {
  const page = await oam.places({ country: 'ml', category: 'pharmacie', cursor });
  page.data.forEach((place) => console.log(place.name));
  cursor = page.meta.nextCursor ?? undefined;
} while (cursor);
```

## Credit the sources

The data comes from OpenStreetMap and other open sources. Their licenses ask you to credit them. `OamMap` does it on its own in every SDK: “© OpenStreetMap” for five seconds or until the first gesture, then an icon that opens the legal page of your server. With your own MapLibre, `createOamAttributionControl` does the same. On a static image, the credit is already written. The rest is in `attribution`, in every answer.

## What will not change

All the addresses start with `/v1`. A change that would break your app would become a `/v2`. The old addresses, without a family (`/v1/directions`, `/v1/geocode`…), still answer: the `Link` header of their answer gives the new one.
