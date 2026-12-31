# OpenAfricaMaps SDK for Laravel

> Toute l’API en PHP, une carte pour Blade, et un faux service pour vos tests.

## Installer

Pour Laravel 12 et 13, avec PHP 8.2 ou plus. La version actuelle est une version d’essai : sans `:^1.0@rc`, Composer la refuse.

```bash
composer require "openafricamaps/laravel:^1.0@rc"
```

Puis, dans `.env` :

```dotenv
OAM_URL=https://cartes.exemple.org
# Clé secrète, pour votre serveur
OAM_API_KEY=
# Clé publique, pour vos pages
OAM_PUBLIC_KEY=
```

| Réglage | Par défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_URL` | aucun | Adresse du service |
| `OAM_PUBLIC_URL` | `OAM_URL` | Adresse du même service pour les navigateurs, quand votre serveur en utilise une autre, dans Docker par exemple |
| `OAM_API_KEY` | aucun | Envoyée par votre serveur, jamais écrite dans une page |
| `OAM_PUBLIC_KEY` | aucun | Écrite dans les pages : pour une carte, donnez-lui seulement les droits `tiles` et `styles` |
| `OAM_TIMEOUT` | `15` | Secondes |
| `OAM_MAX_RETRIES` | `2` | Nouveaux essais après une réponse 429 ou 503 |
| `OAM_CACHE` | `false` | Garde une heure les réponses qui changent peu : adresses, catégories, localités |

## Appeler l’API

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

Une liste est une collection Laravel, et les dates sont des `CarbonImmutable`. Sans la façade, demandez `OpenAfricaMaps\Laravel\OamClient` dans un constructeur. Voir [les méthodes](/docs/sdks#les-methodes).

`allPlaces` parcourt toutes les pages d’une liste. Chaque page est un appel, fait quand la boucle y arrive.

```php
Oam::allPlaces(country: 'ml', category: 'pharmacie')->take(500)->each(fn ($place) => logger($place->name));
```

## Afficher la carte

```blade
<x-oam-map id="pharmacies" :markers="$pharmacies->data" :line="$trip->data->routes[0]" lang="fr" height="60vh" />
```

| Attribut | Ce qu’il accepte |
| :--- | :--- |
| `markers` | Des lieux, des adresses trouvées ou des positions |
| `line`, `lines` | Un ou plusieurs trajets, ou des listes de positions |
| `zones` | Des isochrones, des localités avec leur contour, des polygones |
| `position` | Où se trouve l’utilisateur |
| `center`, `zoom` | Sans eux, autour de ce qui est sur la carte |
| `theme` | `light`, `dark`, `white`, `grayscale` ou `black` |
| `lang`, `height`, `label` | Langue des noms, hauteur, nom pour les lecteurs d’écran |

La carte est l’`OamMap` du [SDK for JavaScript](/docs/javascript#afficher-la-carte), avec ses méthodes et ses événements :

```html
<script>
  document.addEventListener('oam-map:created', ({ target, detail: { map } }) => {
    if (target.id !== 'pharmacies') return;
    map.on('markerclick', (marker) => console.log(marker.id));
    document.querySelector('#nuit').onclick = () => map.setTheme('dark');
  });
</script>
```

Votre application sert elle-même le script de la carte : rien à installer, et aucun site extérieur n’est appelé. Le service doit accepter votre site : c’est son réglage `CORS_ORIGIN`.

### Mettre une icône sur un repère

```blade
<x-oam-map :markers="[
    ['at' => [12.65, -8.0], 'label' => 'Awa', 'color' => '#0f766e', 'icon' => 'motorcycle'],
    ['at' => [12.64, -8.01], 'icon' => asset('logo.png')],
]" />
```

Les noms sont `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. L’icône se dessine dans le rond, qui garde la couleur choisie avec `color`.

Tout autre texte est l’adresse de votre propre image, qui prend la place du rond. Écrivez `new MarkerImage($url, size: 48)` pour choisir son plus grand côté, 40 par défaut. Une image d’un autre site doit autoriser le vôtre (CORS).

## Les erreurs

```php
use OpenAfricaMaps\Laravel\Exceptions\OamApiException;
use OpenAfricaMaps\Laravel\Exceptions\OamConnectionException;

try {
    $trip = Oam::directions($from, $to, mode: TransportMode::Truck);
    if ($trip->meta->modeFallback) logger('Trajet calculé pour une voiture.');
} catch (OamApiException $e) {
    report($e); // $e->code, status, field, requestId, docs
} catch (OamConnectionException $e) {
    return back()->withErrors('Le service de cartes ne répond pas.');
}
```

`OamException` attrape les deux. Quand le service n’a pas de moteur pour un camion ou une moto, il répond avec un trajet en voiture et le dit dans `modeFallback` : vérifiez-le avant de guider un camion.

## Tester votre application

```php
$oam = Oam::fake([
    'geocode' => [['name' => 'Badalabougou']],
    'directions' => new OamApiException('NO_ROUTE_FOUND', 'Aucun trajet', 422),
]);

$this->post('/orders', ['address' => 'Badalabougou'])->assertOk();

$oam->assertCalled('geocode', fn ($call) => $call->parameters['q'] === 'Badalabougou');
$oam->assertNotCalled('matrix');
```

Aucun appel ne sort du test. Chaque méthode donne une vraie réponse enregistrée à Bamako, et ce que vous donnez remplace ses champs.

## Venir de Google Maps ou Mapbox

Les adaptateurs répondent sous la forme des services d’origine, en tableaux. Voir [toute la méthode](/docs/migrer).

```php
$google = app(\OpenAfricaMaps\Laravel\Adapters\GoogleMapsAdapter::class);
$json = $google->directions(['lat' => 12.6392, 'lng' => -8.0028], ['lat' => 12.65, 'lng' => -7.98], language: 'fr');
```

## Ce qu’il ne fait pas

Le guidage en direct se passe sur le téléphone : utilisez le SDK de votre application. Ici, `navigation()` donne les instructions écrites.
