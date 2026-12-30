# Introduction

OAM-Estate met en relation ceux qui cherchent un logement, un terrain ou un local, et ceux qui en proposent, au Mali. On cherche sur une carte, par quartier ou par temps de trajet, et on écrit ou on appelle directement l'annonceur.

C'est l'un des cinq projets du Showcase d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps). Il montre comment utiliser les SDK **Kotlin** et **Swift** dans deux applications natives et un serveur. Il est complet et indépendant : clonez ce dossier seul, il s'installe et se déploie sans les autres.

## Ce qui est propre au terrain

- **Une adresse n'est pas un numéro de rue.** Un bien se place d'un point sur la carte. Le quartier et le repère viennent d'OpenAfricaMaps, et l'annonceur ajoute une indication : « portail vert, deuxième à droite après la pharmacie ».
- **« À vingt minutes à moto du travail » compte plus que « dans tel quartier ».** À Bamako, le fleuve sépare deux rives proches à vol d'oiseau. La recherche par trajet suit les routes et les ponts.
- **Un loyer se paie à l'entrée en plusieurs fois.** La fiche additionne l'avance, la caution et les frais d'agence : « Pour entrer, il faut ».
- **Les papiers d'un terrain sont un sujet.** Titre foncier, permis d'occuper, lettre d'attribution ou rien : l'annonceur doit le dire, et la fiche explique ce que cela implique.
- **La porte ne se montre pas à tout le monde.** Par défaut, la carte dessine un cercle, pas une épingle.
- **Le téléphone est souvent modeste et le réseau lent.** Photos réduites avant l'envoi, favoris lisibles sans réseau, petites images dans les listes, application de 14 Mo.

## Qui fait quoi

| Personne | Où | Pour quoi |
| :--- | :--- | :--- |
| Qui cherche | Application, sans compte | Chercher, lire, garder des favoris |
| Qui cherche, avec un compte | Application | Écrire, demander une visite, voir un numéro, signaler |
| Particulier ou agence | Application | Publier, répondre, mettre en pause, conclure |
| Équipe de relecture | Console | Publier, refuser ou retirer une annonce, traiter les signalements |
| Administration | Console | La même chose, et donner les rôles |

## Ce que ce n'est pas

OAM-Estate ne prend pas de paiement, ne signe pas de contrat, et **ne vérifie pas les papiers d'un bien**. Il le dit dans l'application. Les annonces livrées avec le projet sont inventées et portent la mention « Démo ».

## Lire la suite

Pour l'essayer : [Installation](03-installation.md). Pour comprendre : [Architecture](02-architecture.md). Pour voir l'usage des SDK : [Intégration d'OpenAfricaMaps](06-openafricamaps-integration.md).
