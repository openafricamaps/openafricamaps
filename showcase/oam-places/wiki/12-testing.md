# 12. Tests

| Commande | Ce qu'elle vérifie | Il faut |
| --- | --- | --- |
| `pnpm lint` | Règles de code | |
| `pnpm typecheck` | Types | |
| `pnpm test` | Règles du métier et réunion des sources | |
| `pnpm test:integration` | Contributions, droits, statistiques et recherches, avec PostGIS | La base |
| `pnpm test:e2e` | Parcours dans un navigateur | La base, OpenAfricaMaps, un `pnpm build` |

## Unitaires

Dans `tests/unit` : lecture et écriture des horaires (nuit, fuseau, valeurs que le guide ne comprend pas), adresses parlées, schémas des contributions, droits, adresses de retour, et surtout la réunion des sources. Celle-ci est testée avec des sources en mémoire, que l'on peut couper : ordre, absence de doublon, pagination, correction, retrait, panne.

## Intégration

Dans `tests/integration`. La base `oam_places_test` est recréée et migrée à chaque lancement, à côté de celle du développement. OpenAfricaMaps y est remplacé par une source en mémoire : ces tests portent sur la base et sur les règles, pas sur le service.

## Parcours

Dans `tests/e2e`. Ils utilisent le site construit et **le vrai serveur OpenAfricaMaps**, avec les données du Mali.

`serve.mjs` crée une base, y met les données de démonstration, puis lance le site derrière un relais. Le relais transmet tout au service, et sait le couper : c'est ainsi que la panne est jouée.

```mermaid
flowchart LR
  T[Playwright] --> S[Site, port 4110]
  T -->|coupe ou rétablit| R
  S --> R[Relais, port 4111] --> O[OpenAfricaMaps]
```

| Fichier | Parcours |
| --- | --- |
| `accueil` | Image de la ville, quartiers cliquables et sans recouvrement de 360 à 1920 px, lieux ouverts |
| `recherche` | Recherche au clavier, carte et liste, filtres, quartier, position accordée ou refusée |
| `fiche` | Copie, itinéraire et sa ligne sur la carte, partage, référencement, 404, en-têtes |
| `contribution` | Compte, ajout, suivi, retrait, correction acceptée, signalement |
| `administration` | Refus motivé, retrait et remise d'un lieu, rôle et journal, statistiques, droits |
| `panne` | Service coupé puis rétabli, hors connexion |
| `accessibilite` | axe-core sur toutes les pages, en clair et en sombre |
| `mobile` | Feuille de résultats, crédits visibles, aucun débordement à 360 px |

Un parcours échoue aussi si la page écrit une erreur dans la console : script bloqué, exception, écart entre le serveur et le navigateur.

### Le navigateur

```bash
pnpm exec playwright install chromium
```

Pour se servir de celui de la machine, `E2E_BROWSER=chrome` ou `msedge`.

### Aller plus vite

Chaque port a son site, son relais et sa base. Deux groupes peuvent donc tourner ensemble :

```bash
E2E_PORT=4110 pnpm test:e2e recherche fiche panne --output test-results/a
E2E_PORT=4120 pnpm test:e2e contribution administration --output test-results/b
```

## Intégration continue

`.github/workflows/ci.yml` a deux tâches : `verifier` (règles, types, tests unitaires et d'intégration, construction) et `parcours`, qui ne se lance que si la variable `OAM_URL` du dépôt donne un serveur OpenAfricaMaps joignable.

GitHub ne lit que les workflows placés à la racine d'un dépôt. Tant que ce projet est un dossier d'un dépôt plus grand, il lui en faut un à la racine, avec `defaults.run.working-directory`. À la racine du dépôt OpenAfricaMaps, `.github/workflows/showcase-places.yml` reprend ces vérifications, sans les parcours.

## Ce qui n'est pas testé

- Les navigateurs autres que Chromium.
- Un vrai lecteur d'écran : axe-core ne trouve qu'une partie des défauts.
- La charge.
