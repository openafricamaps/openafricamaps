# Introduction

OAM-Ride est une application de courses pour Bamako : la moto-taxi, le taxi, et le central qui les suit. C'est un projet de démonstration d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), écrit comme un vrai produit : chaque écran parle à une vraie base, et chaque règle d'argent ou de sécurité est vérifiée par le serveur.

## Pour qui

- **Une équipe qui veut lancer un service de courses** et cherche un point de départ honnête, avec ses limites écrites.
- **Un développeur qui découvre OpenAfricaMaps** et veut voir le SDK à l'œuvre : guidage, matrice de temps, recalage GPS, zone de service.

## L'idée

Une adresse à Bamako se dit avec un quartier et un repère, rarement avec un numéro. L'application parle donc comme cela : « Missira, à 160 m au nord-ouest de Total », avec le Plus Code pour être exact. Quand un lieu n'a pas de nom, on le montre du doigt sur la carte.

L'identité est celle du taxi : l'encre et le jaune, le damier, la plaque, et le **lumignon**. Il est allumé quand le chauffeur est libre, il clignote quand on appelle, il s'éteint quand il est pris. Le même signe sert dans l'application et dans la console.

## Les trois parties

| Partie | Qui s'en sert | Technologies |
| :--- | :--- | :--- |
| Application | Le client et le chauffeur, selon le compte | React Native, Expo |
| API | Personne directement | NestJS, PostgreSQL, PostGIS |
| Console, « le central » | L'administration | Next.js |

## Où aller ensuite

- L'essayer : [Installation](03-installation.md).
- Comprendre comment c'est fait : [Architecture](02-architecture.md).
- Voir le SDK en action, et ses défauts : [Intégration d'OpenAfricaMaps](06-openafricamaps-integration.md).
- Savoir ce qui manque : [Limites](09-features.md#limites).
