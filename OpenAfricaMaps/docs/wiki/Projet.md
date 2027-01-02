# Projet

## Le code

Le service est écrit en TypeScript avec NestJS 11 et Prisma 7, sur Node.js 22.

| Dossier | Contenu |
| :--- | :--- |
| `src/public-api/` | L'API publique : recherche, lieux, trajets, cartes, clés, limites, erreurs |
| `src/geo-ops/` | Imports, catalogue des pays, frontières, travaux, mises à jour, administration |
| `src/sync/` | Lecture d'OpenStreetMap et classement des lieux |
| `src/console/` | Clés d'accès, statistiques et réglages |
| `src/settings/` | Réglages qui se changent sans redémarrer, et leurs valeurs permises |
| `admin/` | Pages d'administration (React), servies à `/admin` par l'API |
| `src/cli/` | Commande `oam` |
| `src/tools/` | Lancement des outils, dossiers à versions |
| `src/bootstrap/`, `src/app-modules/`, `src/common/` | Démarrage, assemblage, code partagé |
| `src/prisma/`, `src/redis/` | Base et cache |
| `src/health/`, `src/observability/` | Santé, mesures, journaux |
| `sdks/sdk/` | OpenAfricaMaps SDK for JavaScript |
| `sdks/react-native/` | OpenAfricaMaps SDK for React Native |
| `sdks/flutter/` | OpenAfricaMaps SDK for Flutter |
| `sdks/kotlin/` | OpenAfricaMaps SDK for Kotlin |
| `sdks/swift/` | OpenAfricaMaps SDK for Swift |
| `sdks/laravel/` | OpenAfricaMaps SDK for Laravel |
| `prisma/` | Schéma, migrations, catégories |
| `docker/` | Images, Caddy, règles de conduite d'OSRM |
| `assets/maps/` | Polices et icônes de la carte |
| `test/` | Tests de l'API complète |

### Le chemin d'une requête

Numéro de requête → clé, droits et limite (`ApiKeyGuard`) → contrôle des paramètres → contrôleur → mise en forme `{ data, meta, attribution, requestId }`. En cas d'erreur, `PublicExceptionFilter` donne un code stable et ne laisse sortir aucun détail interne.

### Par où commencer

1. `src/main.ts`, puis `src/bootstrap/http-config.ts` ;
2. `prisma/schema.prisma` ;
3. `src/public-api/public-api.module.ts` et `guards/api-key.guard.ts` ;
4. un domaine : `geocoding/geo-search.service.ts`, `routing/routing.service.ts` ou `maps/maps.service.ts` ;
5. `src/geo-ops/pipeline/territory.pipeline.ts`, pour suivre un import.

## Les tests

| Commande | Rôle |
| :--- | :--- |
| `pnpm test` | Tests unitaires, sans base ni moteur |
| `pnpm test:e2e` | API complète, avec des données simulées |
| `pnpm lint` | Style |
| `pnpm build`, `pnpm build:ops`, `pnpm build:sdk` | Constructions : service, outils, SDK |

Les SDK Flutter, React Native, Kotlin, Swift et Laravel ont leurs propres tests, et chacun son fichier `.github/workflows/sdk-….yml`. Le site (`site.yml`), l'application mobile (`mobile-app.yml`) et chaque application du showcase (`showcase-….yml`) ont aussi le leur. GitHub ne lance que ceux des dossiers modifiés ; les commandes sont dans `CONTRIBUTING.md`. Quand une méthode s'ajoute au SDK JavaScript, les tests de Kotlin, Swift et Laravel échouent tant qu'elle y manque.

Chaque SDK a aussi des tests « en direct », qui lisent un service en marche contenant le Mali : donnez son adresse dans `OAM_URL`, par exemple `http://localhost:3005`. Kotlin lit la clé dans `OAM_KEY`, Laravel dans `OAM_API_KEY`. Ceux de Flutter, de React Native et de Swift, et les parcours du site (`pnpm test:e2e`), n'en envoient pas : lancez-les avec un service de développement, ouvert sans clé.

Ces tests ne remplacent pas un essai sur de vraies données. Après un changement de la carte ou des trajets, essayez-le sur un pays importé.

## Les mises à jour des dépendances

Dependabot, l'outil de GitHub, propose les nouvelles versions chaque lundi : une demande groupée au plus par famille (bibliothèques, outils GitHub, images Docker, et chacun des SDK Kotlin, Swift et Laravel). Les versions majeures et les corrections de sécurité arrivent à part. Les règles sont dans `.github/dependabot.yml`.

Sept mises à jour ne sont jamais proposées, car elles se font à la main :

| Quoi | Pourquoi |
| :--- | :--- |
| **OSRM** | Il refuse les données préparées par une autre version. Changez-le à la fois dans `docker/worker.Dockerfile`, `docker-compose.yml` et `src/tools/tool-runner.ts`, puis lancez `oam routing` |
| **Node.js et Java** (version majeure) | Choisir une version maintenue longtemps |
| **NestJS** (version majeure) | Toute la famille change ensemble |
| **TypeScript** (version majeure) | La configuration du projet est à adapter |
| **Prisma** (version majeure) | Prisma 8 demande de réécrire les requêtes, le schéma et les migrations. Prisma 7 est maintenu jusqu'au 22 juin 2028 |
| **Babel** (version majeure) | React Native 0.89 est fait pour Babel 7. Les deux changent ensemble |
| **Kotlin** (version mineure ou majeure) | Les applications qui utilisent le SDK devraient changer de version aussi. Corrigez alors le minimum annoncé dans `sdks/kotlin/README.md` |

GitHub construit les images Docker quand un `Dockerfile` ou les dépendances changent (`docker.yml`), mais ne les lance pas : après un changement d'image, essayez-la.

## Publier une version

Une version publiée ne se remplace pas : une erreur se corrige avec un nouveau numéro.

1. Écrivez le même numéro dans les cinq fichiers que lit `./scripts/check-versions.sh 1.0.1`, et la date dans `CHANGELOG.md` et `sdks/flutter/CHANGELOG.md`. Swift et Laravel prennent le numéro du tag. Corrigez aussi les commandes d'installation de Docker, Kotlin, Swift et Laravel : `git grep -niE '1\.0\.0-rc|@rc'` les trouve.
2. Fusionnez la branche juste avant : ses textes annoncent une version qui n'existe pas encore. Puis poussez le tag : `git tag v1.0.1 && git push origin v1.0.1`. Relisez les README avant : chaque registre garde celui de la version envoyée. Seul un administrateur du dépôt peut pousser un tag `v*`.
3. Dans l'onglet *Actions*, ouvrez l'exécution puis choisissez « Review deployments », `release` et « Approve and deploy ». Rien n'est publié avant. Le fichier `release.yml` publie ensuite tout le reste : images Docker, six SDK et page de la version. Sans réponse, l'exécution échoue après 30 jours.
4. Suivez l'exécution. Si une étape échoue, corrigez son réglage puis choisissez « Re-run failed jobs » : ce qui est déjà publié est passé.

**npm** publie sans jeton : il reconnaît le fichier `release.yml`. Les deux paquets existent (la `1.0.0-rc.2` a été publiée à la main). Il a été autorisé le 31 décembre 2026, dans les réglages de chaque paquet sur npmjs.com, section « Trusted Publisher ». Pour le refaire :

- choisissez GitHub Actions, avec l'organisation `openafricamaps`, le dépôt `openafricamaps` et le fichier `release.yml` ; laissez l'environnement vide ;
- cochez seulement `Allow npm publish`.

npm demande une première publication dans les deux jours qui suivent. Sans ce réglage, l'étape npm échoue et la page de la version n'est pas créée.

L'accord avant publication vient de l'environnement `release` du dépôt GitHub (*Settings*, *Environments*) : il nomme les personnes qui peuvent accepter et n'admet que les tags `v*`. Ne le supprimez pas : GitHub le recréerait sans demande d'accord, et le tag publierait aussitôt.

Tant qu'aucune version définitive n'existe, une version d'essai devient `latest` sur npm. Ensuite, elle ira sous `next`.

**pub.dev** publie aussi sans jeton. Il a été autorisé le 31 décembre 2026, dans l'onglet « Admin » du [paquet](https://pub.dev/packages/openafricamaps/admin), section « Automated publishing ». Pour le refaire, cochez « Enable publishing from GitHub Actions », avec le dépôt `openafricamaps/openafricamaps` et le modèle de tag `v{{version}}`. Sans ce réglage, l'étape Flutter échoue.

**Maven Central** vérifie les fichiers puis les publie. Ils se téléchargent parfois une demi-heure plus tard.

**Packagist** lit le dépôt `openafricamaps-laravel` (la `1.0.0-rc.2` y a été envoyée à la main). Il voit les nouvelles versions tout seul une fois que son compte GitHub a accès à l'organisation `openafricamaps`. Sinon, le bouton « Update » de la page du paquet le fait.

**Swift Package Manager** n'a pas de registre : il lit le dépôt `openafricamaps-swift` (la `1.0.0-rc.2` y a été envoyée à la main). Le tag suffit pour publier.

**La première publication d'un autre SDK** demande en plus d'enlever les notes qui disent qu'il n'est pas encore dans son registre, et de remettre la commande normale. `git grep -niE "not on (pub|maven|packagist|swift)|pas encore sur (pub|maven|packagist|swift)|(their|leurs) (public )?registr"` les trouve, dans les README, ce wiki et le site.

| Secret du dépôt GitHub | Sert à |
| :--- | :--- |
| `MAVEN_CENTRAL_USERNAME`, `MAVEN_CENTRAL_PASSWORD` | Publier le SDK Kotlin |
| `MAVEN_SIGNING_KEY`, `MAVEN_SIGNING_PASSWORD` | Le signer (clé GPG) |
| `MIRROR_TOKEN` | Copier les SDK Swift et Laravel dans `openafricamaps-swift` et `openafricamaps-laravel` |

Le jeton de Maven Central et `MIRROR_TOKEN` ont une date de fin : refaites-les avant, sinon l'étape échoue. La clé GPG est valable jusqu'au 30 décembre 2028.

Sans son secret, une étape est passée avec un avertissement. Ces deux dépôts existent parce que Swift Package Manager et Packagist veulent le paquet à la racine : on n'y modifie rien à la main.

## Contribuer

Les règles sont dans [CONTRIBUTING](https://github.com/openafricamaps/openafricamaps/blob/main/CONTRIBUTING.md). En bref :

- garder les calculs dans des fonctions simples, hors des contrôleurs ;
- déclarer chaque nouvelle adresse dans `root-resources.ts` et `root-capabilities.ts` (un test le vérifie) ;
- corriger ce wiki dans le même changement que le code ;
- signaler une faille **en privé** : voir [SECURITY](https://github.com/openafricamaps/openafricamaps/blob/main/SECURITY.md).

Une erreur sur la carte se corrige dans [OpenStreetMap](https://www.openstreetmap.org).

## Les licences

| Élément | Licence |
| :--- | :--- |
| Code et SDK | Apache 2.0 |
| Données OpenStreetMap | ODbL 1.0 : « © OpenStreetMap contributors » obligatoire |
| Limites administratives | CC BY-IGO, ODbL ou CC BY 4.0, [selon le pays](Sources-des-limites.md) |
| Lieux Overture | Selon le contributeur |
| Police Noto Sans | SIL OFL 1.1 |
| Styles et icônes Protomaps | BSD 3 et CC0 ; MIT |

Le détail est dans `NOTICE`.

## Le logo et les couleurs

Le dépôt [openafricamaps/brand](https://github.com/openafricamaps/brand) contient les logos, les icônes web, iOS et Android, et la charte. L'idée du logo : un point couleur latérite dans le contour d'un quartier, pour dire où l'on est même quand la rue n'a pas de nom. Couleurs : latérite `#C4502A`, encre `#241C19`, ivoire `#FBF5F4`. Polices : Readex Pro et Fira Sans. Les règles sont dans son fichier `BRAND.md`.

## Glossaire

| Mot | Sens |
| :--- | :--- |
| **API** | Adresses web qu'un programme appelle pour obtenir des données |
| **Bbox** | Rectangle sur la carte : ouest, sud, est, nord |
| **Cache** | Copie d'une réponse, gardée un moment pour aller plus vite |
| **CDN** | Serveurs qui gardent des copies près des utilisateurs |
| **COD-AB** | Frontières officielles réunies par les Nations unies |
| **CORS** | Règle des navigateurs : quel site peut appeler l'API |
| **ETag, 304** | Marque de version d'un fichier ; « vous avez déjà la bonne version » |
| **Extrait (`.osm.pbf`)** | Fichier OpenStreetMap d'un pays |
| **FTS5, R-Tree** | Index de SQLite, pour le texte et pour les positions |
| **Geofabrik** | Site qui publie ces extraits chaque jour |
| **GeoJSON** | Format courant pour les formes géographiques |
| **Géocodage** | Passer d'un nom à une position ; « inverse » : d'une position à un nom |
| **Isochrone** | Zone atteignable en un temps donné |
| **Localité** | Ville, village ou quartier |
| **Map matching** | Recaler une trace GPS sur les routes |
| **MapLibre** | Bibliothèque libre qui dessine la carte |
| **Matrice** | Tableau des durées entre plusieurs points |
| **OSRM** | Moteur de calcul des trajets |
| **Pack** | Zone à télécharger pour l'utiliser sans réseau |
| **Planetiler** | Outil qui fabrique la carte depuis OpenStreetMap |
| **Plus Code** | Adresse courte calculée à partir de la position |
| **PMTiles** | Fichier unique qui contient toutes les tuiles |
| **POI** | « Point d'intérêt » : un lieu, comme une pharmacie |
| **PostGIS** | Extension de PostgreSQL pour la géographie |
| **Protomaps** | Projet qui publie un fond de carte mondial chaque jour |
| **Range** | Demander seulement un morceau de fichier |
| **SDK** | Bibliothèque prête à l'emploi pour appeler l'API |
| **Tuile** | Petit carré de carte |
| **Voronoï** | Découpage où chaque endroit va au point le plus proche |
| **Worker** | Programme qui fait les travaux longs |
