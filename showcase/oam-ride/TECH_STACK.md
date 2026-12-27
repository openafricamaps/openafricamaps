# Technologies et versions

Versions installées, lues dans les locks le 26 décembre 2026. Le raisonnement général est dans [le wiki](wiki/05-technologies.md).

## Commun

| Outil | Version | Pourquoi |
| :--- | :--- | :--- |
| Node.js | 24 | Version à support long |
| pnpm | 11.17.0 | Un lock par partie ; vérifie l'âge des paquets avant de les installer |
| TypeScript | 6.0.3 | Mode strict partout. La 6.0 est la plus récente que suivent tous les outils utilisés |
| `@openafricamaps/sdk` | 1.0.0 | Cartes, recherche, itinéraires, temps, recalage, zone |
| Playwright | 1.66.1 | Parcours à deux fenêtres dans un vrai navigateur |

## Application, `mobile/`

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| `@openafricamaps/react-native` | 1.0.0 | Carte native, guidage, recherche, hors connexion |
| `expo` | 58.1.5 | Projet natif généré, donc jamais modifié à la main |
| `react-native` | 0.88.2 | Celle d'Expo 58 |
| `react`, `react-dom` | 19.3.0 | Celle d'Expo 58 |
| `expo-router` | 58.1.2 | Une route par fichier, la même sur le web |
| `react-native-web` | 0.21.4 | La démonstration dans un navigateur |
| `@maplibre/maplibre-react-native` | 11.5.2 | Carte native, demandée par le SDK |
| `@op-engineering/op-sqlite` | 19.1.1 | Tuiles hors connexion, demandé par le SDK |
| `react-native-blob-util` | 1.2.0 | Téléchargement de la ville, demandé par le SDK |
| `@tanstack/react-query` | 5.108.10 | Ce qui vient du serveur : cache, reprise, erreurs |
| `zustand` | 5.1.1 | Session, position et trajet, en quelques lignes |
| `socket.io-client` | 4.8.4 | Temps réel, reconnexion comprise |
| `@react-native-async-storage/async-storage` | 2.2.0 | Positions en attente |
| `expo-secure-store` | 58.0.4 | Jetons dans le stockage chiffré du système |
| `expo-location` | 58.0.24 | GPS |
| `expo-speech` | 58.0.4 | Voix du guidage |
| `expo-keep-awake` | 58.0.4 | Écran allumé pendant la course |
| `expo-haptics` | 58.0.8 | Une vibration à l'arrivée d'une demande |
| `react-native-svg` | 15.16.0 | Lumignon, véhicules, repères |
| `iconsax-react-native` | 0.0.8 | Icônes |
| Barlow, Barlow Condensed | 0.4.1 | Le dessin des plaques et des panneaux |
| `jest`, `jest-expo` | 30.5.2, 58.0.18 | Tests d'écrans |
| `@testing-library/react-native` | 14.1.1 | Tests par ce que la personne voit |

## API, `api/`

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| `@nestjs/*` | 12.7.6 | Modules, gardes communes à HTTP et WebSocket |
| `socket.io` | 4.8.4 | Temps réel, avec accusé de réception |
| `drizzle-orm` | 0.45.4 | SQL typé, sans cacher verrous ni index partiels |
| `pg` | 8.23.1 | Pilote PostgreSQL |
| `zod` | 4.6.7 | Une entrée validée donne aussi son type |
| `@node-rs/argon2` | 2.2.2 | Argon2id, avec binaire prêt pour chaque système |
| `@nestjs/jwt` | 12.0.6 | Jeton court |
| `@nestjs/throttler` | 6.8.0 | Limite de débit |
| `@nestjs/schedule` | 12.0.5 | Délais des demandes, ménage de nuit |
| `helmet` | 9.0.0 | En-têtes de sécurité |
| `vitest` | 5.1.2 | Tests |
| PostgreSQL, PostGIS | 17, 3.5 | Transactions et recherche spatiale |

## Console, `console/`

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| `next` | 16.5.3 | Pages construites par le serveur, jetons hors du navigateur |
| `react` | 19.3.0 | |
| `tailwindcss` | 4.3.5 | Jetons de couleur en CSS |
| `radix-ui` | 1.10.0 | Base accessible des composants shadcn/ui |
| `recharts` | 3.11.3 | Graphiques en SVG |
| `lucide-react` | 1.96.0 | Icônes |
| `next-themes` | 0.4.6 | Clair, sombre, système |
| `sonner` | 2.0.8 | Messages brefs |

## Ce que nous n'avons pas pris

- **Redis** : la base tient déjà les délais et les verrous.
- **Une bibliothèque d'interface mobile** : elle aurait effacé l'identité du projet.
- **Reanimated, Worklets et Gesture Handler** : une feuille qui glisse et un lumignon qui clignote n'en ont pas besoin, `Animated` suffit. pnpm les ajoutait seul, pour le menu tiroir d'Expo Router, dans une version trop récente pour Expo 58 : `mobile/pnpm-workspace.yaml` les rend facultatifs.
- **Un fournisseur de cartes ou de SMS** : la carte est celle d'OpenAfricaMaps, et l'application ne simule pas de SMS.
