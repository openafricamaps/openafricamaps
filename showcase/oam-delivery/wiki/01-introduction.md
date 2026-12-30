# Introduction

OAM-Delivery livre à Bamako des repas, des courses, des colis et des marchandises. Le projet montre comment construire un service complet de livraison avec [OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps) (OAM), son SDK Flutter et son SDK JavaScript.

## Pour qui

| Personne | Où | Ce qu'elle fait |
| :--- | :--- | :--- |
| **Client** | Application mobile | Trouve un commerce, commande, envoie un colis, suit le livreur |
| **Livreur** | La même application | Accepte des courses, suit sa tournée, remet contre un code |
| **Commerçant** | Console, espace commerçant | Reçoit les commandes, tient ses produits, suit ses ventes |
| **Équipe** | Console, espace d'administration | Valide les dossiers, surveille les commandes, règle les tarifs |

## Ce que le projet prend au sérieux

- **Les adresses imprécises.** Une adresse est un point, un quartier, un repère et une consigne écrite : « portail bleu, deuxième rue ». Le client la choisit avec sa position, une recherche ou un point posé sur la carte.
- **Le réseau instable.** Une étape faite sans réseau est gardée sur le téléphone du livreur, puis envoyée dans l'ordre. Rien ne compte deux fois.
- **Les espèces.** Le livreur encaisse à la porte et remet au commerce l'argent des produits. L'application tient le compte de ce qu'il doit. Aucun paiement mobile n'est affiché, car aucun n'existe ici.
- **La vérité.** Un trajet qui ne peut pas être calculé est annoncé, jamais remplacé par une ligne droite avec une durée inventée. Les données de démonstration portent « Démo », les trajets joués « Simulation ».

## Lire la suite

| Vous voulez | Page |
| :--- | :--- |
| Comprendre comment les parties se parlent | [02 Architecture](02-architecture.md) |
| L'installer | [03 Installation](03-installation.md), [04 Configuration](04-configuration.md) |
| Savoir pourquoi ces outils | [05 Technologies](05-technologies.md) |
| Voir comment les SDK sont utilisés, et leurs défauts | [06 Intégration d'OpenAfricaMaps](06-openafricamaps-integration.md) |
| Lire les tables ou l'API | [07 Base de données](07-database-schema.md), [08 API](08-api-reference.md) |
| Connaître les règles du métier | [09 Fonctions](09-features.md) |
| Vérifier la sécurité | [10 Connexion](10-authentication.md), [11 Sécurité](11-security.md) |
| Tester, déployer, contribuer | [12](12-testing.md), [13](13-deployment.md), [14](14-contributing.md) |
| Sortir d'un problème | [15 Dépannage](15-troubleshooting.md) |
