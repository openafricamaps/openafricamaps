# Plan de simplification — OpenAfricaMaps

Issu de l'audit du 2026-12-24. **Les 15 étapes sont terminées.** État au 2026-12-25, en ligne sur `main`.

**But** : garder un cœur simple et fiable (recherche, adresses, lieux, itinéraires, cartes) et enlever ce qui ne sert pas, avant l'ouverture au public.

## Règles

- Une étape = un commit. Si une étape pose problème, on annule seulement celle-là.
- Après chaque étape : style, tests, tests complets, constructions (API, outils, SDK). Pour les étapes qui touchent la carte ou les itinéraires, essai sur les données du Mali.
- Le code enlevé reste récupérable dans l'historique Git.
- Wiki, README et CHANGELOG sont corrigés dans la même étape que le code.
- Rien n'est poussé sur GitHub sans accord.

## Étape 0 — Mettre à l'abri le travail en cours

- [x] Commiter l'avertissement « trajet voiture à la place du camion ou du tricycle » (`3599073`).

## Partie 1 — Enlever ce que rien n'utilise

Aucun effet pour les utilisateurs.

- [x] **1. Code mort** (1 121 lignes enlevées, `3b8cc44`)
  - Fichiers : `bbox-query.dto.ts`, `pagination.dto.ts`, `country-filter.util.ts`, `is-greater-than-field.validator.ts`, `staging-rows.ts`, `geo-ops/pois/` (avec son test), `route-bbox.ts`, `osm-name.ts`, `target-categories.ts`, `categories-daily.ts`, `categories-services.ts`.
  - Fonctions : `RedisGeoService`, `setNxWithTtl`, `getMany`, `getByPattern`, `@Public()`, `@PublicAsset()`, `slugifyWithSuffix`, `parseKeys`, types `RouteWarning` et `RouteRestrictionWarning`.
- [x] **2. Copies de travail et branches déjà fusionnées**
  - `bloc-b-offline-search`, `bloc-c-navigation-session` (copies et branches) et `feat/protomaps-basemap` (branche).
  - Vérifié : aucun commit manquant dans `main`, aucun fichier modifié.

## Partie 2 — Enlever des fonctions (une décision par étape)

- [x] **3. Bâtiments** — **enlevés** (décision du 2026-12-24, `551392a`)
  - `geo-ops/buildings/`, `/v1/buildings`, `includeBuilding`, commande `oam import-buildings`, `buildings()` du SDK. Environ 940 lignes avec les tests, plus les raccords.
  - Les bâtiments **dessinés sur la carte** restent : ils viennent du fond de carte.
- [x] **4. Vitesses de trafic d'une flotte** — **gardé** (décision du 2026-12-24)
  - Base utile pour un futur trafic réel. Il manque la collecte : transformer les positions GPS d'une application en vitesses par route.
- [x] **5. Deuxième fond de carte (Planetiler)** — **gardé** (décision du 2026-12-24)
  - Ne pas dépendre d'un tiers pour fabriquer la carte. Protomaps reste le choix par défaut, plus léger.
  - Réparé avec Docker (Java 25), puis vérifié le 2026-12-24 par une construction complète de la carte du Mali.
- [x] **6. Nettoyer la base** — fait le 2026-12-24, migration `0010_remove_unused`
  - Table `buildings`, tâches jamais programmées (`REBUILD_SEARCH_INDEX`, `VALIDATE_DATA`), `UPDATE_BOUNDARIES`, colonne `parentLocalityId` (jamais remplie).
  - La migration s'arrête, sans rien changer, si l'un de ces éléments contient des données. Essayée sur une base neuve et sur une copie de la base du Mali : contenu des 12 autres tables identique avant et après. Votre vraie base la recevra au prochain démarrage de l'API.
- [x] **7. SDK Flutter** — retiré, puis **écrit à votre demande** le 2026-12-25 dans `packages/flutter`. Reste à faire : essai sur un vrai téléphone, recherche hors ligne.

## Partie 3 — Simplifier ce qui reste

- [x] **8. Clés d'accès : de quatre façons à deux** — fait le 2026-12-25
  - Garder `OAM_API_KEYS` et les clés créées par l'administration.
  - Enlever `OAM_API_KEYS_FILE`, `OAM_PUBLIC_KEYS`, `OAM_KEY_ALLOWED_ORIGINS` et les options écrites dans la clé (`|scopes=…`).
  - Étape de sécurité : une installation qui utilise un ancien réglage doit refuser de démarrer avec un message clair, jamais s'ouvrir à tous.
- [x] **9. Camion, tricycle, piéton, vélo : de trois réglages à deux** — fait le 2026-12-25
  - Adresses des moteurs remplies d'avance dans `docker-compose.yml`. Il reste `OAM_PROFILES` et `--profile full`.
- [x] **10. Couches prévues pour d'autres moteurs** — fait le 2026-12-25
  - Enlever `routing-provider.ts` et l'équivalent pour les adresses : il n'y a qu'un moteur de chaque.
  - Une troisième couche du même genre, pour l'import des lieux, est partie aussi.
- [x] **11. Choix des données à importer** — fait le 2026-12-25
  - Les 18 cases du catalogue étaient toutes cochées par défaut. Il reste deux choix : pays complet, ou frontières seulement. La liste des types de lieux reste, l'import s'en sert.
  - Les cases avaient un défaut : importer seulement les pharmacies effaçait les autres lieux du pays (22 667 sur une copie de la base du Mali).
- [x] **12. Réglages** — fait le 2026-12-25 : `.env.example` réduit aux essentiels (12 au lieu de 52), les autres expliqués dans le wiki. Un test compare les réglages du code avec le wiki.
- [x] **13. Documentation** : un seul wiki de 10 pages dans `docs/wiki/`, environ 10 000 mots au lieu de 26 700.
- [x] **14. Logos et charte** — fait le 2026-12-25
  - `brand/` (116 fichiers, environ 7 Mo) est maintenant dans le dépôt privé `openafricamaps/brand`, avec son historique.
  - L'historique du projet garde les anciens fichiers : le dossier de travail est plus léger, pas un téléchargement complet du dépôt.
- [x] **15. Mises à jour automatiques** — fait le 2026-12-25
  - 15 demandes appliquées : 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 16, 17, 18, 19, 20. La 5, la 8 et la 9 ne servent qu'à la publication : seule une version d'essai les vérifiera.
  - 5 écartées : 7 (OSRM, à changer partout à la fois), 23 et 24 (Node 25, plus maintenu), 10 (TypeScript 6) et 13 (NestJS 12), à reprendre à la main.
  - Les suivantes arriveront groupées, une par semaine et par famille.
  - `main` est envoyé et les 20 demandes sont fermées sur GitHub.

## Défauts trouvés en vérifiant la documentation

- [x] Planetiler ne démarrait pas dans l'image du worker (Java 21 au lieu de 25).
- [x] Une quinzaine de réglages écrits dans `.env` n'étaient pas transmis aux conteneurs par `docker-compose.yml` (limite par minute, durées aux heures de pointe, durées de cache…).
- [x] L'envoi des vitesses de flotte échouait avec Docker : l'API n'avait pas le droit d'écrire dans `data/osrm`. Elle écrit maintenant dans `data/traffic`, et rien d'autre.
- [x] Images de carte (`/v1/maps/static`) : textes en carrés avec Docker (aucune police dans l'image de l'API), bandes vides dans l'eau au bord des tuiles, noms de lieux répétés. Touchait les deux fonds de carte.
- [x] Après une coupure de Redis de quelques secondes, l'API et le worker ne s'en servaient plus jusqu'à leur redémarrage (`b1f3361`). Trouvé en essayant les mises à jour.

## Ce qu'on ne touche pas

Recherche, adresses, lieux, tous les calculs d'itinéraire, les deux fonds de carte, vitesses de trafic, mode hors ligne, navigation GPS, import et mise à jour des pays, sécurité, SDK TypeScript.

## Et ensuite

1. Votre audit, sur un projet plus petit.
2. Ce qui n'a jamais été vérifié : installation sur un serveur neuf, import d'un autre pays, navigation sur un vrai téléphone.
3. Une version d'essai, seule façon de vérifier les outils de publication mis à jour.
4. Ouverture au public (étape 10 de `PLAN.md`), avec votre accord. Le dépôt `openafricamaps/brand` est à ouvrir en même temps : le wiki y renvoie.
