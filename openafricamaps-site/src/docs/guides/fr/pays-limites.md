# Pays et limites

> Ajouter un pays, le tenir à jour, et choisir d’où viennent ses limites.

## Installer un pays

Dans le dossier du service, `OpenAfricaMaps/`, deux commandes suffisent. Ici pour le Sénégal (`sn`) :

```bash
docker compose exec worker oam add sn
docker compose exec worker oam import sn --wait
```

L’import télécharge le pays depuis OpenStreetMap et ses limites administratives, puis recalcule les trajets et la carte. Les 54 pays d’Afrique sont au catalogue. L’écran **Pays** de l’[administration](/docs/admin) fait la même chose avec des boutons.

Les trajets et la carte sont calculés pour tous vos pays visibles à la fois. Plus il y en a, plus il faut de mémoire : environ 17 fois la taille de leurs fichiers OpenStreetMap.

## Les commandes utiles

Chacune commence par `docker compose exec worker`.

| Commande | Ce qu’elle fait |
| :--- | :--- |
| `oam doctor` | Vérifie la base, les outils, le disque et le réseau |
| `oam countries` | Liste les 54 pays, et ceux que vous avez |
| `oam update` | Réimporte les pays dont les données ont changé |
| `oam schedule sn weekly` | Choisit la fréquence : `manual`, `daily`, `weekly` ou `monthly` |
| `oam boundaries sn --wait` | Réimporte les limites, et rien d’autre |
| `oam disable sn`, `oam enable sn` | Cache un pays, ou le remontre. Ses données sont gardées |
| `oam remove sn --yes` | Supprime un pays et toutes ses données |
| `oam status`, `oam jobs` | Montre les pays, et les travaux en cours |

## D’où viennent les limites

Nous préparons un fichier par pays, avec ses régions, ses cercles ou ses communes, et le nom que chaque pays leur donne. L’import le télécharge tout seul : vous n’avez rien à chercher.

- **Les fichiers :** les 54 sont [sur GitHub](https://github.com/openafricamaps/openafricamaps/releases/tag/boundaries), et tout le monde peut les télécharger. Pour le Mali : [ml.geojson.gz](https://github.com/openafricamaps/openafricamaps/releases/download/boundaries/ml.geojson.gz). Ils sont en GeoJSON, compressés avec gzip.
- **Les sources :** surtout l’OCHA et les services nationaux, sinon OpenStreetMap, la FAO et la Banque mondiale. La [liste complète](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/Sources-des-limites.md) donne la source, la date et la licence de chaque pays.

Quand nous publions un fichier plus récent, `oam boundaries` le prend. Les trajets, la carte et vos lieux ne changent pas.

Quelques pays ne sont pas encore complets, faute de source libre et récente :

| Pays | Ce qu’il y a |
| :--- | :--- |
| Tchad | Les 23 provinces, sans les départements |
| Maroc | 10 régions sur 12 |
| Cap-Vert, Égypte, São Tomé-et-Príncipe | Un seul niveau |
| Guinée équatoriale | 15 districts sur 19 |

## Utiliser votre propre fichier

Votre fichier est plus récent ou plus détaillé que le nôtre ? Mettez-le dans le dossier `data/` du service, puis :

```bash
docker compose exec worker oam boundaries ml regions.geojson --wait
```

Avec un fichier par niveau, donnez-les du plus grand au plus petit. Chaque zone trouve toute seule celle qui la contient :

```bash
docker compose exec worker oam boundaries ml regions.geojson cercles.geojson communes.geojson --wait
```

Le fichier doit être en **GeoJSON**, en longitude et latitude (WGS 84), avec des surfaces et non des points. Un fichier Excel ou CSV ne convient pas : il n’a pas les contours. Seul le nom est obligatoire :

```json
{
  "type": "FeatureCollection",
  "openafricamaps": { "attribution": "Nom de votre source, 2026" },
  "features": [
    {
      "type": "Feature",
      "properties": { "name": "Kayes" },
      "geometry": { "type": "Polygon", "coordinates": [[[-11.4, 14.4], [-9.5, 14.4], [-9.5, 13.1], [-11.4, 14.4]]] }
    }
  ]
}
```

| Champ de `properties` | Rôle |
| :--- | :--- |
| `name` ou `nom` | Le nom. Obligatoire |
| `level` | 1 pour les plus grandes zones, puis 2, 3 et 4. Sans lui, c’est le rang du fichier dans la commande |
| `code` | Le code de la zone. Gardez le même d’une version à l’autre : son identifiant dans l’API ne change alors pas |
| `parent` | Le code de la zone qui la contient. Sans lui, la position décide |
| `localType` | Sa nature, si elle n’est pas celle de son niveau, comme `District` pour Bamako |
| `names` | Ses noms dans d’autres langues : `{"bm": "Kayi"}` |

Les champs des fichiers de l’OCHA et de geoBoundaries sont reconnus aussi.

- S’il y a une erreur, la commande dit laquelle, et les zones déjà là restent.
- Votre fichier sert de nouveau à chaque import du pays. Pour revenir au nôtre : `oam boundaries ml --reset`.

## Citer les sources

La page `/legal` de votre service montre déjà la source des limites de chaque pays installé. Pour votre propre fichier, elle montre le texte écrit dans `attribution`.

Si vous utilisez nos fichiers ailleurs, dans un rapport ou sur une carte imprimée, copiez cette phrase :

```text
Limites administratives : OCHA (COD-AB) et les services nationaux, CC BY-IGO ; © les contributeurs d’OpenStreetMap, ODbL ; FAO (GAUL 2024) et Banque mondiale, CC BY 4.0. Contours simplifiés par OpenAfricaMaps.
```

## Les quartiers

Ils ne sont pas dans ces fichiers : ils viennent d’OpenStreetMap. Beaucoup n’y sont qu’un point ; le service estime alors leur contour, et le dit avec `boundaryIsApproximate`.

Pour lire les zones et les quartiers depuis votre application, voyez [Boundaries API](/docs/boundaries). Pour savoir quelle zone contient un point, voyez [Geofencing](/docs/geofencing).
