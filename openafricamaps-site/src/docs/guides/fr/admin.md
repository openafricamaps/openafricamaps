# Gérer son service

> L’administration : pays, clés, réglages et imports, sans toucher à un fichier.

## Où elle se trouve

C’est votre propre service qui la donne, à l’adresse `/admin` : par exemple `https://cartes.exemple.org/admin`, ou `http://localhost:3000/admin` sur votre ordinateur. Elle est en français ou en anglais, claire ou sombre, et marche sur un téléphone.

Ce site garde seulement la [carte](/fr/carte) pour essayer le service. Rien ne se gère d’ici.

## Entrer

Le code est la valeur de `OAM_ADMIN_TOKEN`, dans le fichier `.env` du serveur. En production, il lui faut au moins 32 caractères : sans eux, l’administration reste fermée.

```bash
# .env
OAM_ADMIN_TOKEN=un-long-code-que-personne-ne-devine
```

- Le navigateur garde le code dans cet onglet seulement. Fermez l’onglet, et vous êtes sorti.
- Celui qui connaît le code peut tout changer : donnez-le à peu de monde.
- `OAM_ADMIN_UI=false` ferme ces pages. Les adresses `/v1/admin` répondent toujours au code.

## À quoi sert chaque écran

| Écran | Ce que vous y faites |
| :--- | :--- |
| **Vue d’ensemble** | Voir les chiffres clés, les derniers travaux et ce qui demande votre attention |
| **État du service** | Voir quels programmes marchent, et ce que les applications obtiennent |
| **Réglages** | Changer la carte, les trajets, les textes, les limites et votre contact |
| **Pays** | Ajouter un pays, l’importer, le mettre à jour, le montrer ou le masquer |
| **Travaux** | Suivre les imports et les calculs, reprendre celui qui a échoué |
| **Carte** | Vérifier sur une carte ce que contient vraiment la base |
| **Mes lieux** | Ajouter vos boutiques, dépôts ou points relais, un par un ou par fichier CSV |
| **Clés d’accès** | Créer une clé par application, la limiter, la renouveler, l’annuler |
| **Fonctions** | Éteindre ce que vous ne voulez pas proposer |

## Un premier parcours

Exemple : vous ouvrez un service de livraison au Mali.

1. **Pays** : cherchez le Mali, appuyez sur « Ajouter », puis sur « Importer ».
2. **Travaux** : suivez l’import, étape par étape. Vous pouvez fermer la page, le travail continue. Les routes et le fond de carte sont ensuite calculés tout seuls.
3. **Carte** : choisissez le Mali, puis « Pharmacies ». Si Bamako se couvre de points, les données sont là.
4. **Clés d’accès** : créez une clé publique pour votre application, avec le droit `routing` si elle calcule des trajets. Copiez-la tout de suite : elle n’est montrée qu’une fois.

Dès la première clé, le service en demande une à chaque application. Voir [Clés, erreurs et limites](/docs/cles-erreurs-limites).

Dans **Pays**, « Limites seulement » réimporte les régions et les communes, sans le reste. Pour utiliser votre propre fichier, voir [Pays et limites](/docs/pays-limites).

## Vérifier les données sur la carte

L’écran **Carte** montre les lieux, les localités et les zones administratives de la base, pour tous les pays : même un pays masqué, ou dont l’import n’est pas fini. Seuls vos pays sont dessinés, sans leurs voisins.

| Filtre | Choix |
| :--- | :--- |
| Pays | Un seul, ou tous |
| Ce qu’on montre | Lieux, localités ou zones |
| Catégorie | Pharmacies, écoles, marchés… |
| Source | OpenStreetMap, Overture, ou vos propres lieux |
| Information manquante | Catégorie, adresse, téléphone ou horaires |
| Type de localité, niveau de zone | Ville, village, quartier… ou région, commune… |
| Nom | Une partie du nom |

Le nombre à côté de chaque choix dit combien il y en a. Cliquez sur un point pour lire ses détails.

Cette carte sert à vérifier, pas à modifier. Vos propres lieux se changent dans **Mes lieux**, tous les autres sur [OpenStreetMap](https://www.openstreetmap.org) : la correction arrive avec une prochaine mise à jour du pays.

## Quand un import s’arrête

- **Il manque un outil.** Avec Docker, le service le télécharge tout seul. Il vérifie les outils avant de télécharger le pays.
- **Le réseau est coupé.** Le téléchargement continue là où il s’était arrêté.
- **Une étape échoue.** Dans **Travaux**, ouvrez le travail, lisez la raison, puis appuyez sur « Reprendre ». Les étapes déjà finies sont sautées, tant que le fichier d’OpenStreetMap est le même. Avec un fichier plus récent, elles sont refaites.
- **Le disque.** Les données temporaires d’un import qui a échoué sont supprimées.

Un pays jamais importé reste caché aux applications jusqu’à ce que son import soit complet.

## Ce qui se règle

Ces réglages s’appliquent sans redémarrer. Les valeurs de `.env` restent le point de départ : un choix fait dans **Réglages** passe avant elles, et vous pouvez y revenir à tout moment.

| Groupe | Ce qu’il contient |
| :--- | :--- |
| Carte et données | Fournisseur du fond de carte, fréquence et heures des mises à jour |
| Trajets | Moyens de transport, correction des durées, heures de pointe |
| Recherche et textes | Langue habituelle, distance habituelle d’une recherche, nombre d’adresses |
| Limites | Demandes par minute, taille d’une demande |
| Exploitant | Votre nom et votre contact, sur la page légale |

Si vous changez le fournisseur du fond de carte, toutes les cartes suivent. La première fois, la nouvelle carte est d’abord fabriquée, toute seule : l’ancienne reste affichée jusque-là. Ensuite, on passe de l’une à l’autre en quelques secondes.

Les mots de passe, les adresses et les ports restent dans `.env` : changez-les là, puis redémarrez.
