# 14. Contribuer au code

## Avant de commencer

Installez le projet ([page 3](03-installation.md)), puis lisez l'[architecture](02-architecture.md). Pour un changement important, ouvrez d'abord un ticket.

## Règles

**OpenAfricaMaps passe par le SDK.** Un nouvel appel s'écrit avec `askOam`, dans `src/server` ou `src/sources`. Si le SDK ne sait pas faire quelque chose, on l'écrit dans la [page 6](06-openafricamaps-integration.md#défauts-et-limites-du-sdk-constatés) au lieu de contourner par HTTP.

**Le serveur décide.** Une action commence par `requirePermission` et valide son entrée. Une page d'administration commence par `requirePage`.

**Le domaine reste pur.** `src/domain` n'importe ni la base, ni le SDK, ni React.

**Le fictif se voit.** Une donnée de démonstration a `is_demo` et l'étiquette « Démo ».

**L'inconnu se dit.** Des horaires absents ne veulent pas dire fermé.

## Interface

- Écrire simplement, en français : ce que la personne peut faire, ce qui vient de se passer, ce qu'elle peut essayer.
- Prévoir l'attente, le vide, l'erreur et la panne.
- Vérifier au clavier, à 360 px, et dans les deux thèmes.
- Prendre les couleurs dans les variables de `globals.css`.
- Une animation montre un changement. Elle reste courte et respecte `prefers-reduced-motion`.

## Recettes

**Une rubrique.** Dans `src/domain/categories.ts`, ajoutez-la à la liste avec les `slug` du service, puis son icône dans `src/components/ui/icons.tsx`.

**Un champ de lieu.** Colonne dans `src/db/schema.ts` et migration, champ dans `Place`, règle dans `contribution.ts`, saisie dans `place-form.tsx`, lecture dans la fiche.

**Une source.** Voir [Ajouter une source](06-openafricamaps-integration.md#ajouter-une-source).

**Un composant Keyframery.** `node scripts/add-keyframery.mjs <nom>`. Ne modifiez pas ces fichiers : réglez-les par leurs variables CSS.

## Proposer

Une branche, un sujet, un message qui dit pourquoi. Les commandes de la [page 12](12-testing.md) doivent passer. Notez le changement dans `CHANGELOG.md`.
