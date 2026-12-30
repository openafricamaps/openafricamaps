# Contribuer

## Se repérer

```text
contract/            types échangés, rien à l'exécution
api/src/domain/      règles pures : prix, états, choix du chauffeur. Sans base ni réseau
api/src/rides/       devis, courses, appel des chauffeurs
api/src/live/        temps réel, positions
api/src/oam/         le seul endroit de l'API qui parle à OpenAfricaMaps
mobile/src/design/   les composants de l'identité
mobile/src/map/      la carte, native et web
mobile/src/features/ les écrans, par rôle
mobile/src/lib/      réseau, positions, guidage
console/src/server/  lecture de l'API et actions, côté serveur seulement
console/src/app/     les pages
e2e/                 parcours dans un navigateur
```

## Règles du code

- **TypeScript strict**, sans `any`.
- **Une règle métier va dans `domain/`**, avec son test.
- **Le serveur décide.** Un écran n'invente ni prix, ni état, ni droit.
- **Un commentaire dit pourquoi**, pas quoi.
- **Pas de couleur, de taille ni de police dans un écran** : elles viennent de `mobile/src/design/tokens.ts` ou de `console/src/app/globals.css`.
- **Rien de décoratif sans effet** : un bouton fait quelque chose, ou n'existe pas.

## L'interface

- Une cible tactile fait 48 px au moins.
- Un contraste passe AA dans les deux thèmes. `mobile/test/contrast.test.ts` le vérifie.
- Un écran a ses états : chargement, vide, erreur, hors connexion.
- Le mouvement s'arrête quand le système le demande.
- Le texte est en français, au « vous », court. Une erreur dit ce qui se passe et quoi faire.

Regardez vos écrans en 360 px, en clair et en sombre, avec un texte agrandi.

## Vérifier

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm -C api test:integration
```

Un test de navigateur importe `test` depuis `e2e/world.ts` : les fenêtres naissent muettes. Voir [Tests](12-testing.md#aucun-test-ne-fait-de-bruit).

## L'intégration continue

`.github/workflows/ci.yml` vérifie les trois parties et construit les images. GitHub ne lit ce dossier qu'à la racine d'un dépôt : il sert quand OAM-Ride a le sien. À la racine du dépôt OpenAfricaMaps, `.github/workflows/showcase-ride.yml` reprend ces vérifications, sans les parcours. L'intégration et les parcours ne tournent que si la variable `OAM_URL` du dépôt donne un serveur OpenAfricaMaps.

## Mettre à jour le SDK

1. Remplacez les fichiers de `vendor/`.
2. Changez leur nom dans les `package.json` et dans `mobile/pnpm-workspace.yaml`, avec des barres obliques `/`.
3. `pnpm install` dans chaque dossier, puis tous les tests.
4. Relisez [les défauts constatés](06-openafricamaps-integration.md#défauts-et-limites-du-sdk-constatés) : un contournement est peut-être devenu inutile.
