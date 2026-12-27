# Introduction

OAM-Fleet est un poste de suivi de flotte. Une entreprise y voit ses véhicules en direct, rejoue une journée, dessine des zones et reçoit une alerte quand un véhicule y entre ou en sort. Elle y tient aussi ses chauffeurs, ses documents et ses incidents.

C'est une des applications de démonstration d'[OpenAfricaMaps](https://openafricamaps.com). Elle utilise son SDK Laravel comme le ferait un développeur extérieur.

## Pour qui

Une entreprise de transport de Bamako ou de Kayes, avec huit ou cent véhicules : camions sur la route de Koulikoro, camionnettes au grand marché, tricycles dans les quartiers. Trois réalités ont décidé de la conception :

| Réalité | Ce que fait OAM-Fleet |
| :--- | :--- |
| Le réseau coupe, parfois des heures | Un lot de positions en retard complète l'historique, sans fausse alerte |
| Une adresse se dit avec un repère | « Missira, à 40 m au nord de Yossy et Frère », pas « 12.6392, -8.0029 » |
| Une assurance expirée arrête un camion | Rappels trente jours avant, sept jours avant, et à l’échéance |

## La bande

Le chronotachygraphe d'un camion trace la journée sur un papier gradué de zéro à vingt-quatre heures. Cette bande est partout : dans la liste du direct, sur la fiche d'un véhicule, dans l'historique. On lit une journée d'un coup d'œil, et on compare deux véhicules en les regardant l'un sous l'autre.

## Les mots

| Mot | Sens ici |
| :--- | :--- |
| **Organisation** | Une entreprise. Elle ne voit que ce qui est à elle |
| **Boîtier** | L'appareil qui envoie les positions. Un par véhicule |
| **Position** | Une heure, un point, une vitesse, et parfois un cap, le contact et la précision |
| **Trajet** | De la sortie du lieu où le véhicule était posé jusqu'à l'endroit où il se pose |
| **Zone** | Un contour sur la carte, avec ses alertes |
| **Silence** | Un véhicule qui roulait et dont le boîtier ne parle plus |

## La suite

[Architecture](02-architecture.md), [installation](03-installation.md), [fonctionnalités](09-features.md).
