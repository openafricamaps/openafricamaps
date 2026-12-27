# Technologies

Les versions exactes sont dans [`TECH_STACK.md`](../TECH_STACK.md). Voici les raisons.

## Flutter pour l'application

Une seule application pour deux métiers, sur Android et iOS, avec la même base pour la démonstration web. Le SDK Flutter d'OpenAfricaMaps apporte la carte MapLibre, la recherche et `NavigationSession`, le guidage étape par étape.

- **GetX** : état, dépendances et navigation, sans génération de code.
- **`get_storage`** pour ce qui peut se perdre (lectures gardées, file d'attente), **`flutter_secure_storage`** pour les jetons.
- **`geolocator`** suit le livreur écran éteint, avec la notification permanente que demande Android.
- **`flutter_tts`** : la voix du téléphone. Le SDK d'OpenAfricaMaps donne les annonces mais ne parle pas, exprès.
- **`pointer_interceptor`** : sur le web, la carte est une vraie page. Sans lui, elle reçoit les touches destinées aux boutons posés dessus.

## NestJS pour l'API

Des modules nets, et surtout les mêmes gardes pour HTTP et WebSocket. Le code du métier (`api/src/domain/`) n'en dépend pas : ce sont des fonctions, testées sans serveur.

- **Drizzle** : du SQL typé. Les verrous, les index partiels et les fonctions PostGIS restent visibles.
- **Zod** : la validation d'une entrée donne aussi son type.
- **socket.io** : le temps réel avec accusé de réception, et un repli quand le WebSocket ne passe pas.
- **sharp** : une photo envoyée est relue et réécrite, donc nettoyée.

## PostgreSQL et PostGIS

« Ce point est-il dans la zone du commerce ? », « quels livreurs sont à moins de dix kilomètres ? » : la base répond, avec un index. Elle tient aussi les délais et les verrous de la recherche de livreurs, donc **pas de Redis** à installer.

## Next.js pour la console

Les pages sont construites par le serveur : elles arrivent remplies, et les jetons vivent dans des cookies que le JavaScript de la page ne lit pas. Les actions du serveur remplacent une couche d'appels à écrire. Les composants viennent de shadcn/ui et Radix, avec le dessin du projet.

## Ce que nous n'avons pas pris

| Écarté | Pourquoi |
| :--- | :--- |
| Un fournisseur de cartes ou de SMS | La carte est celle d'OpenAfricaMaps. L'application ne simule pas de SMS : le code de remise se lit à l'écran |
| Redis, une file de messages | La base suffit à cette taille |
| Un service de notifications | Il demande un compte chez Google et Apple. Voir [les limites](09-features.md#limites) |
| Un kit graphique mobile | Il aurait effacé l'identité du projet |
| `optimizeFleet` du SDK | Il répartit des livraisons connues d'avance. Ici, chaque commande arrive seule et le livreur choisit |
