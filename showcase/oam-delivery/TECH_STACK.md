# Technologies et versions

Versions installées, lues dans les fichiers de verrouillage le 27 décembre 2026. Le raisonnement général est dans [le wiki](wiki/05-technologies.md).

## Commun

| Outil | Version | Pourquoi |
| :--- | :--- | :--- |
| Node.js | 24 | Version à support long |
| pnpm | 11.17.0 | Un fichier de verrouillage par partie |
| TypeScript | 6.0.3 | Mode strict partout |
| `@openafricamaps/sdk` | 1.0.0 | Trajets, tournées, zones, recherche et carte de la console |
| Playwright | 1.66.1 | Parcours à quatre fenêtres dans un vrai navigateur |

## Application, `mobile/`

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| Flutter, Dart | 3.47.0, 3.13.0 | Une base pour Android, iOS et la démonstration web |
| `openafricamaps` | 1.0.0 | Carte, recherche, guidage étape par étape |
| `maplibre_gl` | 0.28.1 | Le moteur de carte du SDK. Déclaré pour dessiner nos repères |
| `maplibre-gl` (web) | 6.16.0 | Le même moteur, copié dans l'application au lieu d'un CDN |
| `get` | 4.7.3 | État, dépendances et navigation, sans génération de code |
| `get_storage` | 2.1.1 | Lectures gardées, file d'attente, réglages |
| `flutter_secure_storage` | 11.2.0 | Jetons dans le stockage chiffré du système |
| `http` | 1.7.0 | Appels à l'API |
| `socket_io_client` | 3.1.6 | Temps réel, reconnexion comprise |
| `connectivity_plus` | 7.3.1 | Retenter dès que le réseau revient |
| `geolocator` | 14.2.0 | GPS, et suivi écran éteint |
| `flutter_tts` | 4.2.5 | Voix du guidage |
| `wakelock_plus` | 1.8.0 | Écran allumé pendant le guidage |
| `url_launcher` | 6.3.3 | Appeler un numéro |
| `flutter_svg` | 2.6.0 | Les cuvettes et leurs motifs |
| `iconsax_plus` | 1.0.0 | Icônes |
| `pointer_interceptor` | 0.10.1+3 | Boutons posés sur la carte, dans un navigateur |
| `intl` | 0.20.3 | Dates et nombres en français |
| Anek Latin | 1.003 | Une police variable, de l'enseigne au numéro |

`connectivity_plus` et `wakelock_plus` ont une borne haute : leurs versions suivantes demandent un `dbus` que `geolocator` refuse.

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
| `@nestjs/schedule` | 12.0.5 | Vagues de propositions, ménage de nuit |
| `sharp` | 0.35.6 | Photos relues et réécrites en WebP |
| `helmet` | 9.0.0 | En-têtes de sécurité |
| `vitest`, `supertest` | 5.1.2, 7.3.2 | Tests |
| PostgreSQL, PostGIS | 17, 3.5 | Transactions et recherche spatiale |

## Console, `console/`

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| `next` | 16.5.3 | Pages construites par le serveur, jetons hors de portée de la page |
| `react` | 19.3.0 | |
| `tailwindcss` | 4.3.5 | Couleurs de l'identité en variables CSS |
| `radix-ui` | 1.10.0 | Base accessible des composants shadcn/ui |
| `recharts` | 3.11.3 | Graphiques en SVG |
| `lucide-react` | 1.96.0 | Icônes |
| `next-themes` | 0.4.6 | Clair, sombre, système |
| `sonner` | 2.0.8 | Messages brefs |
| `@fontsource-variable/anek-latin` | 6.0.0 | La police, servie par la console |
