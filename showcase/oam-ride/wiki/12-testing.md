# Tests

## Tout lancer

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Ces trois commandes n'ont besoin ni de base ni de réseau. Les suivantes demandent la base (`pnpm db:up`) et OpenAfricaMaps :

```bash
pnpm -C api test:integration
```

Et les parcours dans un vrai navigateur, sur les versions construites :

```bash
pnpm db:setup
pnpm -C api build
pnpm -C console build
EXPO_PUBLIC_SIMULATE=4 pnpm -C mobile build:web
pnpm test:e2e
```

Playwright lance les trois serveurs, ou se sert de ceux qui tournent déjà. Arrêtez `pnpm simulate` avant : ses chauffeurs prendraient la course.

## Ce qui est couvert

| Suite | Outil | Contenu |
| :--- | :--- | :--- |
| API, unitaires | Vitest | Tarif, machine à états, choix du chauffeur, numéros, trace GPS |
| API, intégration | Vitest, PostGIS, OpenAfricaMaps | Comptes et droits, serveur neuf, devis, course complète, acceptation simultanée, positions, temps réel |
| Application | Jest, Testing Library | Connexion, recherche, commande, suivi, demande au chauffeur, consignes, contrastes des deux thèmes |
| Console | Playwright | Refus d'un client, validation, suspension, tarif, statistiques, journal |
| Course complète | Playwright | Un client et un chauffeur, deux fenêtres, de la commande à l'encaissement |

L'intégration utilise sa propre base, `oam_ride_test`, créée toute seule sur le même serveur. Elle ne touche pas à vos données.

**L'acceptation simultanée** envoie les réponses de plusieurs chauffeurs en même temps. Un seul reçoit la course ; les autres, un refus clair.

## Aucun test ne fait de bruit

Le guidage parle. Sous Windows, la voix d'un navigateur sort par le système : `--mute-audio` ne la coupe pas à coup sûr. `e2e/silence.ts` remplace donc `speechSynthesis` avant la première ligne de chaque page. Les phrases sont gardées, et le parcours les vérifie : la demande, des consignes, l'arrivée.

Importez toujours `test` depuis `e2e/world.ts`, jamais depuis `@playwright/test` : c'est lui qui rend muette chaque fenêtre, même celles ouvertes à la main. Dans Jest, `expo-speech` est un faux.

L'application, elle, garde sa voix et son bouton pour la couper.

## Un vrai navigateur

En local, Playwright prend le Chrome installé. En intégration continue, il télécharge Chromium :

```bash
pnpm exec playwright install --with-deps chromium
```

## La construction Android

Faite le 26 décembre 2026 sous Windows 11, dans le dossier du projet, pour `arm64-v8a` seulement :

```text
BUILD SUCCESSFUL in 12m 36s
685 actionable tasks: 661 executed, 24 up-to-date
```

`app-debug.apk` pèse 95,6 Mo. Les bibliothèques de MapLibre, d'op-sqlite et d'Hermes y sont. Outils : Gradle 9.5.0 au lieu de 9.4.1, NDK 28.2.13676358 au lieu de 27.1, build-tools 36.0.0. C'est une version de développement : elle charge son code depuis Metro. iOS n'a pas été construit.

Le 27 décembre, `assembleRelease` a donné une version autonome de 42,6 Mo, avec le code de l'application dedans. Elle est signée avec la clé d'essai et vise `localhost` : elle sert à essayer sur un téléphone branché, pas à publier. Sur une machine qui manque de mémoire, Gradle peut abandonner avec « Unable to connect to the child process ». Ajoutez alors `--no-daemon --max-workers=1 -Pkotlin.compiler.execution.strategy=in-process`.

## Sur un téléphone

Le 28 décembre 2026, cette version autonome a été ouverte sur un Samsung Galaxy A16 sous Android 17, branché en USB, sans donner accès à la position. Ont été vus : l'accueil, la connexion, la carte native en clair et en sombre, la position de démonstration, le trajet tracé, les prix, et le temps d'arrivée des chauffeurs de `pnpm simulate`. Une course a été commandée, acceptée en quatre secondes par un chauffeur simulé, puis annulée par le client. La session est restée ouverte après une mise à jour de l'application. L'icône des crédits ouvre la fenêtre des sources ; le bouton, un appui à côté et la touche Retour la ferment.

## Ce qu'aucun test ne couvre

La carte native, le GPS, le stockage chiffré, la voix d'un téléphone et la carte hors connexion. Il faut un appareil. À vérifier en premier :

1. le refus de la localisation mène au point posé à la main ;
2. une course entière, écran allumé, avec une vraie coupure du réseau ;
3. la ville téléchargée, puis le mode avion.
