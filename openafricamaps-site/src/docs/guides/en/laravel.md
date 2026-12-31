# OpenAfricaMaps SDK for Laravel

> The whole API in PHP, a map for Blade, and a fake service for your tests.

## Install

For Laravel 12 and 13, with PHP 8.2 or later. The current version is a trial: without `:^1.0@rc`, Composer refuses it.

```bash
composer require "openafricamaps/laravel:^1.0@rc"
```

Then, in `.env`:

```dotenv
OAM_URL=https://maps.example.org
# Secret key, for your server
OAM_API_KEY=
# Public key, for your pages
OAM_PUBLIC_KEY=
```

| Setting | Default | What it does |
| :--- | :--- | :--- |
| `OAM_URL` | none | Address of the service |
| `OAM_PUBLIC_URL` | `OAM_URL` | Address of the same service for the browsers, when your server uses another one, in Docker for example |
| `OAM_API_KEY` | none | Sent by your server, never written in a page |
| `OAM_PUBLIC_KEY` | none | Written in the pages: give it only the rights `tiles` and `styles` for a map |
| `OAM_TIMEOUT` | `15` | Seconds |
| `OAM_MAX_RETRIES` | `2` | New tries after an answer 429 or 503 |
| `OAM_CACHE` | `false` | Keeps for an hour the answers that rarely change: addresses, categories, localities |

## Call the API

```php
use OpenAfricaMaps\Laravel\Enums\TransportMode;
use OpenAfricaMaps\Laravel\Facades\Oam;

$pharmacies = Oam::places(category: 'pharmacie', near: [12.6392, -8.0028], radiusMeters: 2000);

$trip = Oam::directions(
    from: [12.6392, -8.0028],
    to: $pharmacies->data->first()->location,
    mode: TransportMode::Motorcycle,
);

echo $trip->data->routes[0]->durationSeconds;
```

A list is a Laravel collection, and the dates are `CarbonImmutable`. Without the facade, ask for `OpenAfricaMaps\Laravel\OamClient` in a constructor. See [the methods](/docs/sdks#the-methods).

`allPlaces` goes through all the pages of a list. Each page is one call, made when the loop reaches it.

```php
Oam::allPlaces(country: 'ml', category: 'pharmacie')->take(500)->each(fn ($place) => logger($place->name));
```

## Display the map

```blade
<x-oam-map id="pharmacies" :markers="$pharmacies->data" :line="$trip->data->routes[0]" lang="en" height="60vh" />
```

| Attribute | What it takes |
| :--- | :--- |
| `markers` | Places, geocoding results or positions |
| `line`, `lines` | One or several routes, or lists of positions |
| `zones` | Isochrones, localities with their outline, polygons |
| `position` | Where the user is |
| `center`, `zoom` | When omitted, around what is on the map |
| `theme` | `light`, `dark`, `white`, `grayscale` or `black` |
| `lang`, `height`, `label` | Language of the names, height, name for screen readers |

The map is the `OamMap` of the [SDK for JavaScript](/docs/javascript#display-the-map), with its methods and its events:

```html
<script>
  document.addEventListener('oam-map:created', ({ target, detail: { map } }) => {
    if (target.id !== 'pharmacies') return;
    map.on('markerclick', (marker) => console.log(marker.id));
    document.querySelector('#night').onclick = () => map.setTheme('dark');
  });
</script>
```

Your application serves the script of the map itself: there is nothing to install, and no outside site is called. The service must accept your site: that is its `CORS_ORIGIN` setting.

### Icons on the markers

```blade
<x-oam-map :markers="[
    ['at' => [12.65, -8.0], 'label' => 'Awa', 'color' => '#0f766e', 'icon' => 'motorcycle'],
    ['at' => [12.64, -8.01], 'icon' => asset('logo.png')],
]" />
```

The names are `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. The icon is drawn inside the dot, in the `color` of the marker; it turns dark on a light colour.

Any other text is the address of your own picture, which takes the place of the dot. Write `new MarkerImage($url, size: 48)` to choose its longest side, 40 by default. A picture of another site must allow yours (CORS), and `img-src` must allow it if the page has a Content Security Policy.

## Errors

```php
use OpenAfricaMaps\Laravel\Exceptions\OamApiException;
use OpenAfricaMaps\Laravel\Exceptions\OamConnectionException;

try {
    $trip = Oam::directions($from, $to, mode: TransportMode::Truck);
    if ($trip->meta->modeFallback) logger('This route was computed for a car.');
} catch (OamApiException $e) {
    report($e); // $e->code, status, field, requestId, docs
} catch (OamConnectionException $e) {
    return back()->withErrors('The map service does not answer.');
}
```

`OamException` catches both. When the service has no engine for a truck or a motorcycle, it answers with a car route and says so in `modeFallback`: check it before guiding a truck.

## Test your application

```php
$oam = Oam::fake([
    'geocode' => [['name' => 'Badalabougou']],
    'directions' => new OamApiException('NO_ROUTE_FOUND', 'No route', 422),
]);

$this->post('/orders', ['address' => 'Badalabougou'])->assertOk();

$oam->assertCalled('geocode', fn ($call) => $call->parameters['q'] === 'Badalabougou');
$oam->assertNotCalled('matrix');
```

No call leaves the test. Each method answers with a real answer recorded in Bamako, and what you give replaces its fields.

## Move from Google Maps or Mapbox

The adapters answer in the shape of the original services, as arrays. See [the whole method](/docs/migrate).

```php
$google = app(\OpenAfricaMaps\Laravel\Adapters\GoogleMapsAdapter::class);
$json = $google->directions(['lat' => 12.6392, 'lng' => -8.0028], ['lat' => 12.65, 'lng' => -7.98], language: 'en');
```

## What it does not do

The live guidance happens on the phone: use the SDK of your app. Here, `navigation()` gives the written instructions.
