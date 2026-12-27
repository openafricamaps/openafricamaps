# Contribuer au code

Le guide complet est dans [wiki/14-contributing.md](wiki/14-contributing.md). L'essentiel :

1. Installez le projet en suivant le [README](README.md).
2. Créez une branche, et gardez un changement par demande.
3. Écrivez un test quand vous corrigez un défaut : il doit échouer sans la correction.
4. Avant d'envoyer : `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`. Si l'interface change, ajoutez `pnpm build && pnpm test:e2e` et regardez les écrans à 360 px et 1280 px, en clair et en sombre.

Trois règles tiennent le projet :

- Les données d'OpenAfricaMaps passent par le SDK, jamais par un appel HTTP direct, et seulement par [`src/server/oam.ts`](src/server/oam.ts).
- Chaque action vérifie le droit de la personne sur le serveur.
- Une donnée fictive porte l'étiquette « Démo ».

En participant, vous acceptez le [code de conduite](CODE_OF_CONDUCT.md). Votre code est publié sous licence Apache-2.0.
