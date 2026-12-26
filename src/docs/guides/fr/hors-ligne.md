# Travailler sans réseau

> Une ville entière dans le téléphone : la carte, les rues, les lieux.

## Ce qui marche sans réseau

| | Sans réseau |
| :--- | :--- |
| Afficher la carte, en clair et en sombre | Oui |
| Chercher une localité, une rue, un lieu | Oui |
| Trouver les lieux autour de soi | Oui |
| Continuer un guidage déjà commencé | Oui |
| Calculer un nouveau trajet | Non |
| Trouver l’adresse d’un point | Non |

## Préparer une zone

Sur le serveur, celui qui gère le service choisit un rectangle : ouest, sud, est, nord.

```bash
docker compose exec worker oam offline-pack bamako \
  --bbox -8.12,12.52,-7.88,12.72 --name "Grand Bamako" --country ML
```

Le Grand Bamako tient en moins de 6 Mo : 3,5 Mo de carte et 2,1 Mo de recherche, avec 145 localités, 2 249 rues et 8 338 lieux.

## Dans une application Flutter

Sur Android et iOS. Le SDK s’occupe du téléchargement, de la vérification et de la recherche.

```dart
import 'package:openafricamaps/offline.dart';
import 'package:path_provider/path_provider.dart';

final maps = OfflineMaps(oam, await getApplicationDocumentsDirectory());

// Une fois, avec du réseau.
final pack = (await oam.offlinePacks()).data.first;
await maps.download(pack, lang: 'fr', onProgress: (done) => print(done));

// Ensuite, sans réseau.
final area = maps.installed().first;
final streets = area.search('hopital gab', near: position);
final pharmacies = area.nearby(position, category: 'pharmacie');
```

```dart
OamMap(client: oam, center: area.pack.bounds.center, style: area.style())
```

- Un téléchargement coupé reprend où il s’était arrêté quand vous rappelez `download()`.
- Chaque fichier est comparé à son empreinte : un fichier abîmé n’est jamais utilisé.
- `area.isOlderThan(pack)` dit s’il faut télécharger à nouveau. L’ancienne version sert jusqu’à ce que la nouvelle soit complète.
- La première zone apporte aussi les lettres de la carte, environ 3 Mo, partagées ensuite par toutes.
- Appelez `area.close()` avant `maps.delete(id)`.

Cette bibliothèque ne se compile pas pour le web : ne l’importez que dans du code que le web n’utilise pas.

Le téléchargement et la recherche sont vérifiés avec de vrais fichiers. L’affichage de la carte téléchargée n’a pas encore été essayé sur un vrai téléphone.

## Garder la recherche quand le réseau tombe

Le champ de recherche passe seul à la zone téléchargée.

```dart
OamSearchField(
  client: oam,
  onSelected: (choice) => print(choice.point),
  fallback: area.suggest,
)
```

## Dans une page web

Le SDK for JavaScript donne les adresses des deux fichiers. La carte est au format PMTiles, que MapLibre sait lire avec la bibliothèque `pmtiles`. La recherche est une base SQLite.

```ts
const { data } = await oam.offlinePacks();
const map = await fetch(oam.offlinePackDownloadUrl(data[0].id));
const search = await fetch(oam.offlinePackSearchUrl(data[0].id));
```

La carte de démonstration de ce site le fait déjà : ouvrez [Hors ligne](/fr/carte#/hors-ligne).
