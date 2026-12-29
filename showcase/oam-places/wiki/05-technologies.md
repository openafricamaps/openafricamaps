# 5. Technologies

Les versions exactes et les raisons de chaque choix sont dans [TECH_STACK.md](../TECH_STACK.md). Cette page dit où chaque outil intervient.

```mermaid
flowchart LR
  subgraph Interface
    React --> Keyframery --> UISDK[UI SDK]
    React --> Tailwind
  end
  subgraph Application
    Next[Next.js] --> Zod
    Next --> BetterAuth[Better Auth]
    BetterAuth --> Drizzle
    Next --> Drizzle --> pg[node-postgres]
  end
  React --> Next
  Next --> SDK["SDK OpenAfricaMaps"]
  pg --> PostGIS[(PostGIS)]
```

## Next.js

Pages du dossier `app`, rendues par le serveur à chaque demande : elles dépendent de la session, de l'heure et des horaires. Les écritures sont des actions du serveur. `src/proxy.ts` pose la politique de sécurité du contenu.

Next.js ne relance pas la mise en page (`layout`) à chaque navigation. Le droit d'accès est donc vérifié dans chaque page d'administration, avec `requirePage`.

## Drizzle et PostGIS

Le type `geometry` de Drizzle 0.45 oublie le système de coordonnées. `src/db/point.ts` définit le sien, en WGS 84. Les distances se calculent en `geography`, donc en mètres, et l'index porte sur la même expression.

## Keyframery

Les composants viennent du registre de [Keyframery](https://keyframery.com). `shadcn add` place deux fichiers du même nom dans le même dossier, et le second écrase le premier : `scripts/add-keyframery.mjs` garde leur rangement.

```bash
node scripts/add-keyframery.mjs dialog
```

Le mouvement est réglé dans `src/app/globals.css`, sobre et court. Il s'arrête quand l'appareil demande moins d'animations.

## shadcn/ui

Les tableaux, cartes, champs, étiquettes et messages viennent de [shadcn/ui](https://ui.shadcn.com), dans `src/components/ui`. Avant d'écrire un composant, on regarde s'il y existe :

```bash
pnpm dlx shadcn@latest add dialog
```

Les boutons, menus et dialogues restent ceux de Keyframery, pour leur mouvement.

## Style

Les couleurs sont des variables CSS : des fonds clairs, un bleu pour toutes les actions (`--primary`), et le jaune du mil (`--millet`) pour le seul lieu choisi. Chaque thème a les siennes, avec un contraste d'au moins 4,5:1 pour le texte.

Chaque famille de lieux a en plus sa couleur : terre pour les restaurants, feuille pour les pharmacies, hibiscus pour la santé… `src/domain/tones.ts` dit quelle catégorie prend laquelle. Un élément la reçoit par `data-tone`, puis se sert de `bg-tone`, `text-tone` ou `bg-tone-wash`. La carte lit les mêmes valeurs ; un test vérifie qu'elles restent identiques et lisibles.

Le motif des bandeaux et la frise du pied de page (`src/components/site/weave.tsx`) reprennent les losanges du bogolan.

Une seule police, Atkinson Hyperlegible Next. Les titres (`title`) se distinguent par leur taille, sans gras.
