# Contribuer

Merci de votre aide. Le guide complet est dans [le wiki](wiki/14-contributing.md) ; voici l'essentiel.

1. Ouvrez une issue avant un gros changement : dites le problème, pas seulement la solution.
2. Une branche, un sujet.
3. Avant la demande de fusion : `composer check`, `php artisan test`, et `pnpm test:e2e` si vous touchez le direct, l'historique ou les zones.
4. Une règle qui change (découpage d'un trajet, bord d'une zone, droit d'un rôle) vient avec son test et sa page de wiki.
5. Un modèle qui appartient à une flotte utilise `BelongsToOrganization`, et sa page a un test dans `IsolationTest`.

L'interface est en français, au « vous ». Une phrase dit ce qui se passe et ce que la personne peut faire. Les couleurs, les formes et les tailles viennent de [`design/DESIGN.md`](design/DESIGN.md).

Le paquet de `packages/` est le SDK officiel. Ne le modifiez pas : signalez le défaut à OpenAfricaMaps, et notez le contournement dans [la page d'intégration](wiki/06-openafricamaps-integration.md).

En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md). Vos contributions sont publiées sous licence Apache-2.0.
