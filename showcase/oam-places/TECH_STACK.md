# Choix techniques

Les versions sont celles de `pnpm-lock.yaml`.

## Langages et exécution

| Outil | Version | Pourquoi |
| --- | --- | --- |
| TypeScript | 6.0.3 | Mode strict, plus `noUncheckedIndexedAccess`. La version 6, et non 7 : typescript-eslint demande une version inférieure à 6.1 |
| Node.js | 22.12 ou plus, testé avec 24.18 | Version suivie à long terme, `process.loadEnvFile` sans dépendance |
| pnpm | 11.17.0 | Fichier de verrouillage strict, disque économisé |
| SQL | PostgreSQL 17 | Contraintes et index écrits dans la base, pas seulement dans le code |

## Application

| Bibliothèque | Version | Rôle | Pourquoi elle |
| --- | --- | --- | --- |
| Next.js | 16.5.3 | Pages, API, actions | Pages rendues par le serveur : elles se lisent sur un réseau lent et par les moteurs de recherche |
| React | 19.3.1 | Interface | Livré avec Next.js |
| Tailwind CSS | 4.3.5 | Styles | Les couleurs et les polices du guide sont des variables CSS, dans `src/app/globals.css` |
| shadcn/ui | registre | Tableaux, cartes, champs, étiquettes, messages | Le code des composants est dans le dépôt, à notre main |
| Radix UI | 1.10.1 | Comportement des composants shadcn/ui | Clavier et lecteurs d'écran déjà traités |
| class-variance-authority | 0.7.1 | Variantes des composants | Demandé par les composants shadcn |
| Keyframery | registre | Composants animés | Référence de mouvement du projet, ajoutée par le registre shadcn |
| UI SDK (`@ui-sdk/core`, `@ui-sdk/react`) | 0.1.0-beta.24 | Comportement des composants Keyframery | Imposé par Keyframery, voir plus bas |
| Lucide | 1.96.0 | Icônes | Une seule famille, en SVG |
| Zod | 4.6.7 | Validation | Un schéma sert à la fois aux types et aux contrôles du serveur |
| Better Auth | 1.7.32 | Comptes et sessions | Sessions dans notre base, aucun service extérieur |
| Drizzle ORM | 0.45.4 | Accès à la base | Proche du SQL, que PostGIS demande |
| node-postgres | 8.23.1 | Pilote PostgreSQL | |
| sharp | 0.35.6 | Image de la ville, sur l'accueil | Transforme le dessin d'OpenAfricaMaps en une image légère, une fois, côté serveur |
| cn | 0.5.2 | Réunion de classes | Demandé par les composants shadcn |

## Cartographie

| Élément | Version | Rôle |
| --- | --- | --- |
| `@openafricamaps/sdk` | 1.0.0 | Lieux, recherche, adresses, itinéraires (`OamClient`) et carte (`OamMap`) |
| PostGIS | 3.5 | Lieux du guide : distances en mètres, index spatial |
| MapLibre GL JS | livré dans le SDK | Dessin de la carte. `maplibre-gl` 6.23.1 n'est là que pour ses types |

Le SDK est dans `vendor/`, copié tel quel, pour que l'installation donne partout le même.

## Police

Une seule famille, Atkinson Hyperlegible Next, pour les titres et le texte. Faite pour être lue par des personnes qui voient mal, elle distingue bien `0` et `O`, ce qui sert aux Plus Codes. Les titres se reconnaissent à leur taille, pas à leur graisse. L'application la sert elle-même, sans appel à un tiers.

## Outils de développement

| Outil | Version | Rôle |
| --- | --- | --- |
| Vitest | 5.1.2 | Tests unitaires et d'intégration |
| Playwright | 1.66.1 | Parcours dans un navigateur |
| axe-core pour Playwright | 4.14.1 | Contrôle d'accessibilité |
| ESLint, avec la configuration de Next.js | 10.17.0 et 16.5.3 | Règles de code |
| drizzle-kit | 0.31.11 | Écriture des migrations |
| tsx | 4.23.16 | Script de démonstration |

## Une version bêta, et une seule

Le projet n'utilise que des versions stables, sauf UI SDK, dont Keyframery dépend et qui n'a pas encore de version stable. Sa version est fixée sans `^`. Il ne sert qu'à des composants d'interface (dialogue, menu, liste de suggestions, interrupteur) : aucune donnée ni aucun droit n'en dépend.

## Ce que nous n'avons pas pris

- **Un état global côté navigateur** : l'adresse de la page porte déjà les filtres, et le reste tient dans deux composants.
- **Un cache extérieur** : les réponses d'OpenAfricaMaps sont gardées en mémoire, et l'index du guide dans la base. Une seule instance suffit à une ville.
- **Une bibliothèque de graphiques** : l'unique graphique est un SVG, avec son tableau de chiffres.
- **Une bibliothèque d'animations** : Keyframery anime avec CSS et l'API du navigateur.
