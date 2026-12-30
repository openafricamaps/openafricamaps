# Contribuer

Les règles courtes sont dans [`CONTRIBUTING.md`](../CONTRIBUTING.md). Voici de quoi se repérer.

## Où mettre quoi

```text
contract/              types échangés, rien à l'exécution
api/src/domain/        règles pures : frais, états, horaires, tournée. Sans base ni réseau
api/src/orders/        prix, commandes, recherche de livreurs
api/src/couriers/      service, positions, tournées
api/src/shops/         marché et espace commerçant
api/src/oam/           le seul endroit de l'API qui parle à OpenAfricaMaps
mobile/lib/features/   les écrans, par sujet
mobile/lib/data/       modèles, dépôts, API, temps réel, file d'attente
mobile/lib/common/     composants de l'identité, carte, états d'écran
mobile/lib/utils/theme/ couleurs, lettres, formes, mouvement
console/src/server/    lecture de l'API et actions, côté serveur seulement
console/src/app/       commerce/ et admin/
design/                l'identité, et les scripts qui dessinent
e2e/                   parcours dans un navigateur, en silence
```

## Règles du code

- **Le serveur décide.** Un écran n'invente ni prix, ni état, ni droit.
- **Une règle du métier va dans `domain/`**, avec son test.
- **Rejouable.** Une étape peut arriver deux fois : la seconde ne change rien.
- **Un seul fichier touche la carte** dans chaque interface.
- **TypeScript strict**, sans `any`. En Dart, imports `package:`, jamais relatifs.
- **Aucune couleur hors des thèmes** : `design_tokens.dart` et `globals.css`.
- **Un commentaire dit pourquoi**, pas quoi.

## L'interface

- Une cible tactile fait 48 px au moins, une action de livreur 60.
- Un contraste passe 4,5:1 dans les trois thèmes.
- Chaque écran a ses états : chargement, vide, erreur, hors connexion.
- Français, au « vous », phrases courtes. Une erreur dit quoi faire.
- Un bouton fait quelque chose, ou n'existe pas.
- Dans l'application, donnez un `identifier` stable à ce qu'un test doit toucher : `Named(id: 'order-send', …)`.

Regardez vos écrans à 320 et 390 px, dans les trois thèmes, avec un texte agrandi, et la console à 1 280 px.

## Ajouter une étape à une commande

1. `api/src/domain/order-state.ts` : la règle, puis son test.
2. `api/src/orders/orders.service.ts` : ce qu'elle écrit.
3. `contract/index.d.ts`, puis `mobile/lib/data/models/models.dart`.
4. Le contrôleur du bon rôle, et un test d'intégration avec un autre compte : il doit recevoir `404`.
5. Les écrans, et [la page des fonctions](09-features.md).

## Avant la demande de fusion

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm -C api test:integration
```

Et `pnpm test:e2e` si un écran a changé. Voir [les tests](12-testing.md).

## L'intégration continue

[`ci.yml`](../.github/workflows/ci.yml) vérifie les trois parties, compile un APK et construit les images. GitHub ne lit ce dossier qu'à la racine d'un dépôt : il servira quand OAM-Delivery aura le sien. À la racine du dépôt OpenAfricaMaps, `.github/workflows/showcase-delivery.yml` reprend ces vérifications, sans les parcours. L'intégration et les parcours demandent une variable `OAM_URL`, l'adresse d'un serveur OpenAfricaMaps.

## Mettre à jour un SDK

1. Remplacez la copie dans `vendor/`, sans rien y changer, et notez son origine dans [`vendor/README.md`](../vendor/README.md).
2. Pour Flutter, vérifiez la version de MapLibre attendue par `OamMap.webEngineFolder`, puis `package.json` et `scripts/web-engine.mjs`.
3. `pnpm run setup`, puis tous les tests.
4. Relisez [les défauts constatés](06-openafricamaps-integration.md#défauts-et-limites-du-sdk-constatés) : un contournement est peut-être devenu inutile.
