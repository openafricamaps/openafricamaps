# OpenAfricaMaps, l'application web

Un site de cartes pour le Mali, construit sur votre service OpenAfricaMaps. Il montre toutes les fonctions du service, chacune dans son écran. Il marche sur ordinateur et sur téléphone, en clair et en sombre.

## Démarrer

Il faut deux programmes : le **service** (les données et les calculs) et ce **site** (ce que l'on voit).

1. Dans le dossier `OpenAfricaMaps`, démarrez le service avec `pnpm start:dev`. Il répond sur `http://localhost:3005`.
2. Dans ce dossier, la première fois : `pnpm install`.
3. Démarrez le site avec `pnpm dev`, puis ouvrez <http://localhost:5180>.

Si le service est à une autre adresse, copiez `.env.example` en `.env` et changez `OAM_URL`.

## Quel écran pour quelle fonction

| Écran | Ce qu'on y fait | Fonctions du service |
| --- | --- | --- |
| **Explorer** | Chercher un lieu, une rue, un quartier, un code Plus ou une position. Filtrer par catégorie, ou « ouvert maintenant ». Toucher la carte pour avoir l'adresse d'un point. Garder des favoris. | `search`, `geocode`, `geocode/autocomplete`, `geocode/reverse`, `places`, `places/categories`, `places/{id}`, `nearest`, `eta` |
| **Trajet** | Aller d'un point à un autre, avec des étapes, deux itinéraires au choix, et les stations ou pharmacies sur le chemin. | `directions`, `places/along-route` |
| **Trajet › Démarrer** | Se faire guider : flèches, voix, nouveau calcul si l'on se trompe. Une simulation permet d'essayer sans bouger. | `navigation` |
| **Tournée** | Trouver le meilleur ordre pour plusieurs arrêts, voir toutes les distances, lire et écrire un fichier CSV. | `optimize`, `matrix`, `geocode/batch` |
| **Zones** | Voir jusqu'où l'on va en 10 minutes, et compter les lieux dans une zone, un cercle ou un dessin. | `isochrone`, `places/aggregate`, `places` |
| **Territoire** | Descendre du pays à la région, au cercle, au quartier, avec les limites et les lieux de chacun. | `countries`, `countries/{iso2}/areas`, `areas/{id}`, `localities`, `places` |
| **Outils › Adresses en lot** | Traiter une liste entière d'adresses ou de positions. | `geocode/batch`, `geocode/reverse/batch` |
| **Outils › Trace GPS** | Remettre un parcours enregistré sur les vraies routes. | `map-matching` |
| **Outils › Image de carte** | Fabriquer une image PNG, WebP ou SVG. | `maps/static` |
| **Outils › Pour développeurs** | Essayer les réponses au format Google Maps et Mapbox, copier les adresses des cartes. | SDK, `maps/metadata`, `maps/styles`, `tiles/basemap.pmtiles`, `docs` |
| **Outils › État du service** | Voir ce qui tourne, ce que le service sait faire, les mesures et les licences. | `health`, `health/live`, `health/ready`, `capabilities`, `metrics`, `legal` |
| **Hors ligne** | Télécharger une ville, puis chercher et se repérer sans connexion. | `offline/packs`, `…/download`, `…/search` |
| **Administration › Résumé** | Chiffres et demandes reçues. | `admin/console/overview`, `usage` |
| **Administration › Pays** | Ajouter un pays, l'importer, régler sa mise à jour, le masquer. | `admin/geo/catalog`, `countries` et ses actions |
| **Administration › Travaux** | Suivre les imports, refaire les routes ou la carte, annuler. | `admin/geo/jobs`, `routing-rebuild`, `tiles-build` |
| **Administration › Mes lieux** | Ajouter ses boutiques ou dépôts, un par un ou par fichier. | `admin/geo/places` |
| **Administration › Clés** | Créer, limiter, renouveler et annuler les clés d'accès. | `admin/console/keys` |
| **Administration › Vitesses** | Donner les vitesses mesurées par une flotte. | `admin/geo/routing/traffic-speeds` |

La carte elle-même utilise `maps/styles/{id}`, `tiles/basemap` et `tiles/admin`.

## Essayer sans préparer de fichier

Chaque écran qui demande une liste ou un fichier a un bouton **Préremplir** : trajet, tournée, adresses en lot, trace GPS, mes lieux et vitesses. Il remplit l'écran avec un exemple de Bamako. Rien n'est enregistré dans le service avant que vous validiez.

## Bon à savoir

- **Administration.** Elle demande le code `OAM_ADMIN_TOKEN` du fichier `.env` d'OpenAfricaMaps. Le code reste dans l'onglet et disparaît quand vous le fermez.
- **Imports et calculs.** Le bouton lance un vrai travail, qui peut occuper la machine longtemps. En local, le service le fait lui-même, sauf si `GEO_WORKER_ENABLED=false`. Sur un serveur, c'est le programme « worker », qui doit tourner.
- **Première clé.** Tant qu'aucune clé n'existe, le service répond à tout le monde en développement. Dès la première clé, il la demande à chaque application. Le bouton « Utiliser dans cette application » la règle ici.
- **Carte hors ligne.** Le service doit d'abord en préparer une. Dans le dossier `OpenAfricaMaps` : `node dist/cli/oam.js offline-pack bamako --bbox -8.12,12.53,-7.87,12.73 --name Bamako`. Sans connexion, on cherche et on se repère. Les trajets ont besoin du service.
- **Position sur un téléphone.** Les navigateurs ne donnent la position que sur `localhost` ou en `https`. Il faudra un vrai nom de domaine avec `https` pour s'en servir sur un téléphone.
- **Vélo, tricycle, camion, à pied.** Si le service n'a pas de moteur pour l'un d'eux, il prend le plus proche et l'écran le dit.

## Mettre en ligne

`pnpm build` écrit le site dans `dist/`. L'adresse du service (`OAM_URL`) y est inscrite à ce moment-là.

Le serveur web doit aussi relayer `/oam-server/v1/admin/`, `/oam-server/metrics` et `/oam-server/health` vers le service, sans l'en-tête `Origin`, comme le fait `vite.config.ts`. Sans ce relais, tout marche sauf l'administration et l'état du service. `pnpm preview` donne un exemple complet sur votre machine.

## Vérifier

| Commande | Ce qu'elle vérifie |
| --- | --- |
| `pnpm typecheck` | Les types |
| `pnpm test` | Les calculs et la lecture des fichiers |
| `pnpm test:e2e` | Chaque écran, dans un vrai navigateur (Edge sous Windows). Le service doit tourner. |

Les essais envoient beaucoup de demandes à la fois. Démarrez le service avec `OAM_RATE_LIMIT_PER_MINUTE=3000` pour ne pas toucher sa limite de 600 par minute.

Les essais de l'administration **modifient les données**. Ils sont passés, sauf si vous donnez `E2E_ADMIN_CODE`. Ne le faites que sur une copie de la base.

## Où est quoi

- `src/screens/` : un fichier par écran.
- `src/components/` : les morceaux partagés (champ de recherche, fiche d'un point, boutons).
- `src/map/` : la carte et ce qu'on dessine dessus.
- `src/lib/` : les échanges avec le service, les réglages, les fichiers, le hors ligne.
- `vendor/` : le SDK OpenAfricaMaps, copié ici parce qu'il n'est pas encore publié.
