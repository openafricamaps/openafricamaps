# Technologies

Les versions exactes, avec la raison de chaque choix, sont dans [TECH_STACK.md](../TECH_STACK.md). Cette page explique les décisions qui comptent.

## L'application : Expo, en version de développement

Expo gère la configuration native et la navigation. **Expo Go ne suffit pas** : MapLibre et SQLite sont du code natif, qu'il ne contient pas. On construit donc l'application une fois, puis tout le JavaScript se recharge à chaud comme d'habitude.

Pas de bibliothèque d'interface. Les composants de `mobile/src/design` sont peu nombreux et portent l'identité du projet : une bibliothèque aurait donné l'allure de toutes les autres applications.

Les animations utilisent `Animated`, livré avec React Native. Une feuille qui glisse et un lumignon qui clignote n'en demandent pas plus. Reanimated, Worklets et Gesture Handler ne sont donc pas installés : `mobile/pnpm-workspace.yaml` les rend facultatifs pour le menu tiroir d'Expo Router, que l'application n'utilise pas.

L'état tient dans trois endroits, chacun pour une raison : React Query pour ce qui vient du serveur, Zustand pour la session, la position et le trajet en cours, `useState` pour le reste.

## L'API : NestJS

Des modules, une injection qui rend les tests simples, et un même modèle de garde pour HTTP et WebSocket. Les entrées passent par Zod plutôt que par des classes décorées : le schéma donne aussi le type.

Drizzle écrit le SQL sans le cacher. C'est nécessaire ici : verrous de ligne, index uniques partiels et PostGIS sont le cœur du projet.

## La base : PostgreSQL et PostGIS

PostGIS trouve les chauffeurs autour d'un point avec un index spatial. Les courses demandent des transactions : c'est une base relationnelle, pas un cache, qui doit dire à qui est la course.

**Pas de Redis.** Les délais des demandes sont des dates dans la base, relues chaque seconde. Un redémarrage au milieu d'une recherche ne perd donc rien.

## La console : Next.js

Les pages sont construites par le serveur, qui garde les jetons. Le navigateur ne reçoit que le code des parties vivantes : la carte, les graphiques, les formulaires.

shadcn/ui n'est pas une dépendance mais du code copié dans `console/src/components/ui`, réglé sur nos couleurs. Recharts dessine les graphiques ; chacun a aussi son tableau de chiffres.

## Les tests

Vitest pour l'API, Jest pour l'application (l'outil prévu par Expo), Playwright pour les parcours dans un vrai navigateur. Détail dans [Tests](12-testing.md).
