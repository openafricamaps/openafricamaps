# Données

## D'où viennent les données

| Source | Ce qu'on y prend | Licence |
| :--- | :--- | :--- |
| **OpenStreetMap**, par les extraits quotidiens de Geofabrik | Routes, villes, quartiers, rues, lieux | ODbL |
| **COD-AB** (OCHA, Nations unies) | Frontières officielles : régions, cercles, communes | CC BY-IGO, selon le pays |
| **geoBoundaries** | Frontières, si COD-AB n'a pas le pays | CC BY 4.0 |
| **Protomaps** | Fond de carte prêt à découper | ODbL (données) |
| **Overture Maps** | Lieux en plus, si vous les importez | Selon le contributeur |

La mention « © OpenStreetMap contributors » est **obligatoire** dans toute application. L'API la joint à ses réponses et aux styles de carte. La page `/legal` de votre installation présente toutes les licences.

## Importer un pays

```bash
docker compose exec worker oam add sn
docker compose exec worker oam import sn --wait
```

L'import suit sept étapes :

| Étape | Ce qui se passe |
| :--- | :--- |
| 1. Frontières | COD-AB d'abord, sinon geoBoundaries, sinon les frontières d'OpenStreetMap |
| 2. Téléchargement | Extrait du pays chez Geofabrik, seulement s'il a changé |
| 3. Chargement | `osmium` garde les localités, les rues et les limites, puis `osm2pgsql` les verse dans un espace temporaire de la base |
| 4. Localités | Villes, villages, quartiers et tous leurs noms ; calcul des zones de quartier |
| 5. Rues | Rues qui ont un nom. L'espace temporaire est effacé à la fin |
| 6. Lieux | `osmium` extrait les lieux, qui sont classés puis enregistrés |
| 7. Bilan | Le pays passe à l'état `READY` : l'API le sert |

Deux travaux partent ensuite tout seuls : le calcul des routes et la fabrication de la carte, **pour tous les pays importés à la fois**. Avec `--no-follow-ups`, ils ne partent pas : c'est utile quand on importe plusieurs pays à la suite.

Un pays est `PENDING` (ajouté, pas encore importé), `READY` (servi) ou `DISABLED` (données gardées, mais cachées).

### Les 54 pays

Tous les pays d'Afrique sont décrits dans `src/geo-ops/catalog/africa-countries.ts` : code, extrait Geofabrik, langue, côté de conduite, fuseau horaire. À savoir :

- Le Sénégal et la Gambie partagent le même extrait.
- **14 pays roulent à gauche** : `BW`, `KE`, `LS`, `MU`, `MW`, `MZ`, `NA`, `SC`, `SZ`, `TZ`, `UG`, `ZA`, `ZM`, `ZW`. Les trajets en tiennent compte quand *tous* les pays importés roulent à gauche.
- Seul le Mali a été vérifié en entier jusqu'ici. Le Sénégal a été installé avec la `1.0.0-rc.1` et essayé à Dakar : recherche, carte et trajets.

### Choisir ce qu'on importe

Il y a deux choix :

| Choix | Ce qui est importé | Comment |
| :--- | :--- | :--- |
| Pays complet | Tout ce qui est décrit plus haut | `oam import <code>` ou `POST /v1/admin/geo/countries/{id}/import` |
| Frontières seules | Pays, régions, cercles, communes | `POST /v1/admin/geo/countries/{id}/boundaries` |

« Frontières seules » sert surtout à mettre à jour celles d'un pays déjà importé : le reste ne change pas, et ni les routes ni la carte ne sont refaites. Sur un pays nouveau, la mise à jour automatique importera le reste ensuite ; pour l'éviter, mettez sa fréquence à `manual`.

On ne peut pas importer une partie des lieux seulement : l'import efface les lieux absents du fichier lu, donc les autres types disparaîtraient.

## Les zones de quartier

Dans OpenStreetMap, un quartier est parfois une surface, souvent un simple point. Pour ces points, l'import calcule des **cellules de Voronoï** : chaque endroit est rattaché au quartier dont il est le plus proche, à 2,5 km au plus et sans sortir du pays. Un vrai contour, quand il existe, passe toujours avant.

Les grandes frontières sont aussi coupées en morceaux de 256 sommets au plus. Trouver la commune d'un point devient beaucoup plus rapide, car PostgreSQL n'examine que les morceaux proches.

## Zones et heure locale

Deux services répondent à partir de ces limites :

- **`POST /v1/regions/geofence`** dit quelles zones contiennent chaque point. Une zone est une zone administrative (`area`, avec son identifiant), un polygone GeoJSON, ou un cercle (`center` et `radiusMeters`, 5 000 m par défaut et 50 000 au plus). Un point hors de tout reçoit la zone la plus proche et la distance jusqu'à son bord. 100 points et 50 zones au plus. **Rien n'est enregistré** : le service ne surveille pas les véhicules, c'est l'application qui demande.
- **`GET /v1/regions/timezone`** donne le fuseau et l'heure locale d'un point. Il y a un seul fuseau par pays : l'est de la RD Congo reçoit donc l'heure de Kinshasa, avec une heure d'écart.

## Les lieux

Chaque élément nommé d'OpenStreetMap est rangé dans l'une des **18 catégories** :

`restaurant-alimentation`, `boulangerie-patisserie`, `pharmacie`, `sante-clinique`, `lieu-de-culte`, `supermarche`, `boutique-kiosque`, `marche-commerce`, `banque-transfert`, `station-service`, `hotel-hebergement`, `coiffure-beaute`, `mode-habillement`, `garage-reparation`, `education-ecole`, `telephonie-electronique`, `services-administration`, `sport-loisirs`.

Le classement suit cinq règles, dans cet ordre :

1. écarter ce qui n'est pas une destination (bancs, poubelles, toilettes, abris…) ;
2. reconnaître les lieux de culte, sans se tromper sur « Pharmacie de la Mosquée » ;
3. lire les étiquettes d'OpenStreetMap ;
4. sinon, lire le nom (CSCOM, dépôt pharmaceutique, garage…) ;
5. sinon, ranger les commerces et artisans restants. Ce qui ne correspond à rien est ignoré.

**Les arrêts de transport** font exception : leur nom cite le lieu d'à côté (« Pharmacie Da » est un arrêt de bus). Il ne sert donc jamais à choisir leur catégorie ; seule une vraie étiquette compte (`amenity=pharmacy`, `amenity=bus_station`…). Sans elle, l'arrêt nommé d'après un lieu connu reste un repère, trouvé par son nom, avec `category: null`. Les autres arrêts sont ignorés.

Chaque lieu reçoit aussi un **score de notoriété** de 0 à 100, qui sert à choisir les bons repères : un hôpital compte plus qu'une boutique.

### Ajouter des lieux d'Overture

```bash
docker compose exec worker oam import-overture ml --file /data/overture-ml.geojsonseq
```

Le fichier (GeoJSON ou GeoJSONSeq) est à préparer vous-même. OpenStreetMap garde la priorité : un lieu d'Overture situé à moins de 50 m d'un lieu OpenStreetMap au nom proche est ignoré.

### Ajouter vos propres lieux

Agences, entrepôts, points relais : envoyez-les par l'administration, 500 au plus par requête. Ils apparaissent aussitôt dans la recherche et **survivent à tous les imports**.

```bash
curl -X POST http://localhost:3000/v1/admin/geo/places \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"country":"ML","items":[{"externalId":"agence-1","name":"Agence Hamdallaye","latitude":12.6392,"longitude":-8.0028,"categorySlug":"banque-transfert"}]}'
```

Champs facultatifs : `address`, `phone`, `website`, `openingHours`, `tags`. Les `tags` sont publics, comme le reste du lieu : n'y mettez rien de privé.

Pour les afficher tous dans une application : `GET /v1/places?source=custom`.

L'identifiant d'un lieu dit d'où il vient : `n123`, `w456` ou `r789` pour OpenStreetMap, `ov:…` pour Overture, `custom:…` pour les vôtres.

## Mettre à jour

Le worker regarde toutes les dix minutes si un pays doit être vérifié. Il ne le réimporte que si Geofabrik a publié un extrait plus récent. Un nouvel import remplace les données du pays et efface ce qui a disparu d'OpenStreetMap, sans toucher à Overture ni à vos lieux.

```bash
oam schedule ml daily          # manual, daily, weekly, monthly, cron ou default
oam update                     # vérifier maintenant
oam update ml --force          # réimporter même sans nouveauté
```

## Les travaux

Les travaux attendent dans la table `geo_jobs`, et le worker les prend un par un. Pourquoi pas un outil spécialisé ? PostgreSQL suffit, et rien ne se perd si le serveur redémarre.

| Type | Rôle |
| :--- | :--- |
| `IMPORT_COUNTRY` | Importer un pays |
| `REBUILD_ROUTING` | Recalculer les routes de tous les pays |
| `BUILD_TILES` | Refaire la carte |

Un pays ne peut avoir qu'un travail en cours (`409` sinon). Le worker donne un signe de vie toutes les 30 secondes : un travail sans nouvelles depuis 5 minutes est marqué en échec, et le suivant peut partir.

### Quand un travail s'arrête

Appuyez sur « Reprendre » dans la page Travaux de [`/admin`](Exploitation.md#ladministration), ou relancez la même commande (`oam import ml --wait`).

| Ce qui s'est arrêté | Ce qui se passe à la reprise |
| :--- | :--- |
| Le téléchargement du pays | Il continue où il a été coupé. Le worker réessaie d'abord seul, quatre fois |
| Une étape de l'import | Les localités et les rues déjà finies sont gardées, si l'extrait d'OpenStreetMap est le même. Avec un extrait plus récent, tout est refait |
| Les routes ou la carte | Le calcul repart du début. La version inachevée a été effacée ; l'ancienne est restée en service |

Exemple mesuré sur le Burkina Faso : un import arrêté à l'étape des lieux après 2 min 27 s'est terminé en 33 secondes à la reprise.

Dans tous les cas, l'espace temporaire de la base et les fichiers inachevés sont effacés, et un pays jamais importé reste caché jusqu'à la fin de son premier import.

Le worker vérifie aussi, **avant de télécharger**, que les outils sont là et qu'il reste assez de place sur le disque. Hors de Docker Compose (`OAM_TOOLS=docker`), il télécharge lui-même les images qui manquent.

## La base de données

PostgreSQL 16 avec PostGIS 3.4. Le schéma est dans `prisma/schema.prisma`.

| Table | Contenu |
| :--- | :--- |
| `countries`, `admin_level_labels` | Pays, et nom de leurs niveaux (« Région », « Cercle »…) |
| `admin_area`, `admin_area_parts` | Zones administratives, et leurs morceaux pour la recherche rapide |
| `localities` | Villes, villages, quartiers |
| `geo_names` | Tous les noms d'un endroit : langues, surnoms, anciens noms |
| `categories`, `places` | Catégories et lieux |
| `streets` | Rues nommées. Elles servent aux adresses ; les trajets utilisent d'autres fichiers |
| `geo_jobs` | Travaux |
| `api_keys`, `api_key_usage_daily` | Clés créées par l'administration, et leur usage par jour |

Extensions utilisées : `postgis` (géométrie), `ltree` (arbre pays › région › commune), `pg_trgm` (recherche malgré les fautes de frappe), `unaccent` (accents ignorés), `btree_gist` (index combinés).

Deux types de position cohabitent : `geography` pour mesurer des distances en mètres, `geometry` pour les surfaces et le dessin. Les tuiles des frontières sont produites par la fonction SQL `admin_area_tiles`.

Les migrations et les 18 catégories sont appliquées à chaque démarrage de l'API avec Docker.

**À sauvegarder** : la base, à cause de vos lieux et de vos clés. Le reste se reconstruit.

## Les fichiers

| Dossier de `data/` | Contenu |
| :--- | :--- |
| `extracts/` | Extraits OpenStreetMap |
| `osrm/<mode>/<version>/` | Réseau routier |
| `tiles/<version>/` | Carte (`basemap.pmtiles`) et sa fiche (`meta.json`) |
| `offline/` | Packs hors ligne |
| `sources/` | Données mondiales de Planetiler, moins de 1 Go pour le Mali |
| `tmp/` | Fichiers temporaires |

Un petit fichier `current` indique la version en service. Une nouvelle version est préparée à côté, puis `current` change d'un coup ; les deux dernières versions sont gardées, et pour la carte, au moins une de chaque [fournisseur](Cartes-et-hors-ligne.md#les-deux-façons-de-fabriquer-la-carte).
