# Technologies

Les versions exactes sont dans [`TECH_STACK.md`](../TECH_STACK.md). Cette page donne les raisons.

## Deux applications natives

Le projet doit montrer les SDK Kotlin et Swift. L'écran est écrit deux fois, en Compose et en SwiftUI, et chaque application suit les habitudes de son système : partage, appareil photo, trousseau ou Keystore, retour par le geste.

Ce qui n'est pas de l'écran est isolé pour être testé sans téléphone :

- sur Android, Robolectric dessine les écrans sur l'ordinateur ;
- sur iOS, `EstateKit` contient les modèles, les règles et les phrases, sans SwiftUI. Il se teste aussi sous Linux.

## Ktor plutôt que Spring

Une cinquantaine d'adresses, une base, un service de cartes. Ktor suffit, démarre vite, et les essais le font tourner avec 300 Mo de mémoire pour Java. Le SDK Kotlin d'OpenAfricaMaps est fait de fonctions `suspend`, comme Ktor.

## Du SQL écrit à la main

La recherche est du PostGIS : `ST_Intersects`, `ST_MakeValid`, un index spatial partiel. Un ORM demanderait d'écrire ces requêtes en texte de toute façon. `Db.kt` fait moins de cent lignes. Toutes les valeurs passent en paramètres.

## Les photos sur le disque

Un dossier et une adresse impossible à deviner. Pour plusieurs serveurs, il faudra un stockage partagé : seule la classe `Photos` change.

## Sans services Google

La position vient d'Android lui-même. Beaucoup de téléphones vendus en Afrique de l'Ouest n'ont pas les services Google, et rien ici n'en a besoin.

## Ce qui a été écarté

| Écarté | Raison |
| :--- | :--- |
| Kotlin Multiplatform, Compose sur iOS | Le SDK Swift doit être montré pour de vrai |
| Notifications poussées | Elles demandent un compte Google ou Apple propre à chaque installation. L'application regarde les messages quand elle est ouverte |
| Temps réel par WebSocket | L'application regarde toutes les cinq secondes dans une conversation ouverte, toutes les vingt dans la liste. Pour visiter un logement, cela suffit |
| Fil infini de recommandations | On cherche un bien, on ne regarde pas une vitrine |
