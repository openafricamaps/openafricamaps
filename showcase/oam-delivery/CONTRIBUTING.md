# Contribuer

Merci de votre aide. Le guide complet est dans [le wiki](wiki/14-contributing.md) ; voici l'essentiel.

1. Ouvrez une issue avant un gros changement : dites le problème, pas seulement la solution.
2. Une branche, un sujet.
3. Avant la demande de fusion : `pnpm typecheck`, `pnpm lint`, `pnpm test`, et `pnpm -C api test:integration` si vous touchez l'API.
4. Une règle qui change (frais, étape d'une commande, droit d'accès) vient avec son test et sa page de wiki.
5. Un type échangé entre l'API et ses clients change dans `contract/index.d.ts`, puis dans `mobile/lib/data/models/models.dart`.

L'interface est en français, au « vous ». Une phrase dit ce qui se passe et ce que la personne peut faire. Les couleurs, les formes et les tailles viennent de [`design/DESIGN.md`](design/DESIGN.md).

Les paquets de `vendor/` sont les SDK officiels. Ne les modifiez pas : signalez le défaut à OpenAfricaMaps, et notez le contournement dans [la page d'intégration](wiki/06-openafricamaps-integration.md).

**Aucun son pendant les tests.** La voix du guidage est remplacée dans chaque test : voir [les tests](wiki/12-testing.md#aucun-son).

En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md). Vos contributions sont publiées sous licence Apache-2.0.
