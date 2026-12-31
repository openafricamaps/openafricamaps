# Cartes et hors ligne

## Afficher la carte

La carte est faite de **tuiles vectorielles** : de petits carrés qui contiennent des formes, et non des images. L'application les dessine elle-même selon un **style** (couleurs, polices, langue). Avec MapLibre :

```html
<link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<div id="map" style="height: 400px"></div>
<script>
  new maplibregl.Map({
    container: 'map',
    style: 'http://localhost:3000/v1/maps/styles/light?lang=fr&key=VOTRE_CLE_PUBLIQUE',
    center: [-8.0, 12.64],   // MapLibre attend longitude, latitude
    zoom: 12,
  });
</script>
```

La clé est recopiée automatiquement dans les adresses des tuiles. `lang` choisit la langue des noms ; à défaut, le nom local est affiché.

## Les deux façons de fabriquer la carte

| | `protomaps` (par défaut) | `oam` |
| :--- | :--- | :--- |
| Outil | `pmtiles`, qui découpe un fichier mondial publié chaque jour | Planetiler, qui fabrique tout depuis OpenStreetMap |
| Besoin | Peu de mémoire | 2 Go de mémoire, et des données mondiales (eau, relief) dont seule la partie utile est téléchargée : environ 40 Mo pour le Mali |
| Zoom maximum | 15 | 14 |
| Styles | `light`, `dark`, `white`, `grayscale`, `black` | `light`, `dark` |
| Dépendance | Protomaps, au moment de la fabrication seulement | Aucune, une fois les fichiers en place |

**Pourquoi garder les deux ?** Protomaps rend l'installation simple et légère. Planetiler garantit que le projet continue si Protomaps s'arrête.

Pour changer, choisissez le fournisseur dans [`/admin`](Exploitation.md#ladministration), page Réglages. Toutes les cartes suivent, celle de l'administration comprise :

- **S'il a déjà une carte**, elle est servie en 15 secondes. La plus récente de chaque fournisseur est gardée : on passe de l'une à l'autre sans rien refaire. Comptez la place des deux sur le disque.
- **Sinon**, sa fabrication commence toute seule. L'ancienne carte reste affichée jusqu'à la fin.

Avec `.env`, la fabrication se lance à la main :

```bash
# Ajouter dans .env : OAM_BASEMAP_PROVIDER=oam
docker compose up -d api worker
docker compose exec worker oam tiles --wait
```

Les deux cartes n'ont pas la même organisation, donc leurs styles ne sont pas interchangeables. `/v1/maps/styles` donne ceux qui vont avec la carte en service.

Si Protomaps ne répond pas, la carte en service est gardée. S'il n'y en a pas encore, elle est fabriquée avec Planetiler. L'API adopte une nouvelle carte en 15 secondes, sans redémarrer.

Mesuré avec Planetiler sur le Mali entier : moins de 6 minutes, une carte de 236 Mo. Si le réseau coupe pendant le téléchargement, le travail échoue et la carte en service reste ; relancez `oam tiles --wait`.

## Ce que sert l'API

- **Les tuiles du fond de carte** (`/v1/maps/tiles/basemap/…`) et **des frontières** (`/v1/maps/tiles/admin/…`). Les frontières viennent de la base et s'ajoutent en pointillés.
- **Le fichier entier** (`/v1/maps/tiles/basemap.pmtiles`), lisible par morceaux avec l'en-tête `Range`.
- **Les polices et les icônes** (`/static/maps/`). Noto Sans couvre les alphabets latin (avec ɛ, ɔ, ŋ, ɲ), arabe, éthiopien, tifinagh, n'ko et vaï. Aucun site extérieur n'est appelé.
- **`/v1/maps/metadata`** : toutes ces adresses, pour construire son propre style.

## Une image de carte

`/v1/maps/static` produit une image sans navigateur : aperçu WhatsApp, courriel, reçu PDF.

Les noms viennent de la carte, les plus importants d'abord, 18 au plus et sans se chevaucher. L'image Docker contient les polices latine, arabe et éthiopienne ; un nom écrit en n'ko, tifinagh ou vaï s'affiche en carrés sur ces images, pas sur la carte interactive. Sans Docker, ce sont les polices de votre système qui servent.

```text
/v1/maps/static?center=12.6392,-8.0028&zoom=14&size=600x400&format=png&scale=2&markers=12.6392,-8.0028,%23C4502A,A
```

| Paramètre | Valeurs |
| :--- | :--- |
| `center` | Obligatoire |
| `zoom` | 0 à 18 ; 13 par défaut |
| `size` | 64 à 1 280 par côté ; `600x400` par défaut |
| `format` | `svg` (par défaut), `png`, `webp` |
| `scale` | `1`, ou `2` pour les écrans fins |
| `quality` | 10 à 100, pour WebP ; 85 par défaut |
| `theme` | `light`, `dark` |
| `markers` | 50 au plus : `latitude,longitude,couleur,texte`, séparés par une barre verticale (`%7C` dans une adresse) |
| `path` | 200 points au plus, séparés par `;` |

## Sans réseau

Un **pack** contient une zone à télécharger dans l'application : la carte (`.pmtiles`) et une base de recherche (`.search.sqlite`). Les trajets ne sont pas compris.

```bash
docker compose exec worker oam offline-pack bamako \
  --bbox -8.12,12.52,-7.88,12.72 --maxzoom 14 --name "Grand Bamako" --country ML
```

Pour le Grand Bamako : 3,5 Mo de carte et 2,1 Mo de recherche. La base de tout le Mali fait 9,5 Mo.

L'application :

1. lit `GET /v1/maps/offline/packs` : taille, empreinte SHA-256, `downloadUrl` et `searchUrl` de chaque pack ;
2. télécharge les deux fichiers. Une coupure se reprend avec `Range` ; ajoutez `If-Range: <etag>` pour ne pas mélanger deux versions ;
3. vérifie l'empreinte.

Si la commande affiche `0 localities, 0 streets, 0 places`, la zone ne touche aucun pays importé. Un pack ancien sans `searchUrl` se complète en relançant la commande.

### La base de recherche SQLite

Ce format est un contrat : `PRAGMA user_version` vaut `1` et augmentera à chaque changement incompatible. Ouvrez le fichier en lecture seule.

> [!IMPORTANT]
> Il faut SQLite 3.35 ou plus, avec **FTS5** et **R-Tree**. Le SQLite d'Android ne garantit pas FTS5 : joignez votre propre bibliothèque à l'application.

| Table | Contenu |
| :--- | :--- |
| `metadata` | `schema_version`, `pack_id`, `bbox`, `created_at`, `attribution`, `localities`, `streets`, `places` |
| `entries` | Une ligne par localité, rue ou lieu |
| `entries_fts` | Index du texte (`name`, `aliases`, `search_extra`) ; `rowid` = `entries.id` |
| `entries_rtree` | Index des positions : `id`, `min_lng`, `max_lng`, `min_lat`, `max_lat` |

| Colonne de `entries` | Contenu |
| :--- | :--- |
| `id` | Numéro interne, différent à chaque fabrication |
| `kind` | `locality`, `street` ou `place` |
| `importance` | De `5` (grande ville) à `1` (rue ou lieu) |
| `source_id` | Identifiant dans l'API (`n123`, `w456`…) |
| `name`, `aliases` | Nom affiché ; autres noms, un par ligne |
| `search_extra` | Autres écritures, pour la recherche seulement (`Bɛlɛdugu` → `beledugu`) |
| `category`, `osm_tag` | Type de localité, de rue ou de lieu (vide pour un arrêt de transport) ; étiquette OpenStreetMap |
| `area`, `country` | Quartier ou zone ; code du pays |
| `address`, `phone`, `opening_hours` | Détails d'un lieu, s'ils sont connus |
| `lat`, `lng` | Position ; pour une rue, le milieu de son plus long tronçon |

**Chercher par nom.** Mettez chaque mot entre guillemets (en doublant ceux qu'il contient) et `*` après le dernier : `hôpital gab` devient `"hôpital" "gab"*`. Les accents sont ignorés. Une rue a une ligne par tronçon : la requête les réunit.

```sql
-- :query  "hôpital" "gab"*      :lat, :lng  position de l'utilisateur
-- :cos    cos(latitude), calculé par l'application
WITH hits AS MATERIALIZED (
  SELECT e.*, f.rank * e.importance AS score,
         (e.lat - :lat) * (e.lat - :lat)
       + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
    FROM entries_fts AS f
    JOIN entries AS e ON e.id = f.rowid
   WHERE entries_fts MATCH :query
   ORDER BY score            -- négatif : le plus petit est le meilleur
   LIMIT 200
)
SELECT kind, source_id, name, area, category, lat, lng, min(d2) AS d2
  FROM hits
 GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
 ORDER BY score, d2
 LIMIT 20;
```

**Chercher autour de soi.** S'il y a trop peu de résultats, doublez `:dlat` et `:dlng`.

```sql
-- Fenêtre de 2 km : :dlat = 2 / 111.32   :dlng = :dlat / :cos
SELECT e.source_id, e.name, e.area, e.lat, e.lng,
       (e.lat - :lat) * (e.lat - :lat)
     + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
  FROM entries_rtree AS r
  JOIN entries AS e ON e.id = r.id
 WHERE r.max_lng >= :lng - :dlng AND r.min_lng <= :lng + :dlng
   AND r.max_lat >= :lat - :dlat AND r.min_lat <= :lat + :dlat
   AND e.kind = 'place' AND e.category = 'pharmacie'
 ORDER BY d2
 LIMIT 20;
```

La distance en mètres vaut environ `sqrt(d2) * 111320`. Pour les éléments visibles à l'écran, utilisez la même jointure avec les bords de la carte.
