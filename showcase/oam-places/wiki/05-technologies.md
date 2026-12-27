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

## Style

Les couleurs sont des variables CSS : l'indigo des teintures (`--cover`), le jaune du mil (`--millet`), et des neutres teintés. Chaque thème a les siennes, avec un contraste d'au moins 4,5:1 pour le texte. Les titres sont en Ojuju, le texte en Atkinson Hyperlegible Next.
