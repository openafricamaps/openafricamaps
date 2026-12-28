# Contribuer

## Préparer

Suivez [l'installation](03-installation.md). Pendant que vous écrivez du CSS ou du JavaScript, `pnpm dev` remplace `pnpm build`.

## Avant une demande de fusion

```bash
composer check
php artisan test
pnpm build && pnpm test:e2e
```

## Règles du code

- **Une classe de `app/Fleet` ne connaît ni la page ni la requête.** Elle reçoit des objets et rend des objets : elle se teste sans navigateur.
- **Une page ne calcule pas.** Un composant Livewire vérifie le droit, appelle, affiche.
- **Tout modèle d'une flotte utilise `BelongsToOrganization`**, et sa table porte l'organisation dans ses clés étrangères.
- **`Tenancy::everywhere()` est pour les commandes**, jamais pour une page.
- **OpenAfricaMaps peut être en panne.** Un appel depuis une page passe par `AsksMaps`, et l'écran a une phrase pour ce cas.
- Un commentaire dit pourquoi, pas ce que fait la ligne.

## Ajouter un type d'alerte

1. Un cas dans `app/Enums/AlertType.php`, avec son libellé et son icône.
2. L'appel à `AlertBook::raise()`, avec une empreinte qui rend le même évènement unique.
3. Un test qui envoie deux fois le même évènement, et attend une seule alerte.
4. Une ligne dans [les fonctionnalités](09-features.md).

## Ajouter une page

1. Un composant dans `app/Livewire`, une vue, une route, une entrée du menu.
2. Une vue vide, une erreur et un chargement, pas seulement le cas heureux.
3. Une ligne dans `ScreensTest`, `IsolationTest` et `PermissionsTest`.
4. Un regard en clair, en sombre et sur un téléphone de 390 pixels.

## L'interface

En français, au « vous ». Tout composant vient de Flux, rien ne se dessine à la main : la règle est dans [`design/DESIGN.md`](../design/DESIGN.md). Un état n'est jamais dit par la couleur seule. La carte n'est jamais la seule source d'une information.

## Le SDK

`packages/openafricamaps-laravel` est le paquet officiel. **On ne le modifie pas.** Un défaut se signale à OpenAfricaMaps, et son contournement s'écrit dans [l'intégration](06-openafricamaps-integration.md).

## Refaire les routes de la démonstration

```bash
php artisan fleet:record-demo-roads
```

Demande à OpenAfricaMaps les trajets de `app/Demo/Places.php`, et réécrit `database/seeders/data/roads.json`.
