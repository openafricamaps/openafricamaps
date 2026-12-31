# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [SemVer](https://semver.org/lang/fr/).

## [Non publié]

OpenAfricaMaps doit être à jour : le contour d'un quartier se lit par son identifiant.

### Sécurité

- Livewire 4.4.14 corrige une faille critique : un inconnu pouvait exécuter du code sur le serveur (GHSA-cj62-77f8-5j8p). Si votre installation était ouverte à d'autres, changez aussi `APP_KEY` et les mots de passe de la configuration.
- `egulias/email-validator` 4.0.7 et `league/commonmark` 2.13.1 corrigent trois autres failles.

### Modifié

- Toute l'interface vient de Flux, sauf la carte : tables, cartes, listes, états, choix et messages. Du CSS maison, il ne reste que les couleurs de la carte.
- La bande de vingt-quatre heures, le profil de vitesse et le graphique des kilomètres sont remplacés par des tables, des chiffres et des barres de Flux.
- Le SDK Laravel embarqué contient les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et « © OpenStreetMap » restent affichés. Un appui ouvre une fenêtre avec les sources et leurs licences.
- `OAM_PUBLIC_URL` est lue par le SDK (`openafricamaps.public_url`). La configuration `fleet.maps_url` disparaît.
- Le contour d'un quartier se demande par son identifiant, sans refaire la recherche.

### Corrigé

- Dans l'historique, le tracé prend les couleurs du thème quand on passe en sombre ou en clair.

## [1.0.0] - 2026-12-27

Première version.

### Ajouté

- **Direct** : flotte sur la carte et en liste, état de chaque véhicule, alertes, véhicule le plus proche d'une adresse. Sans temps réel, l'écran redemande l'état toutes les quinze secondes et le dit.
- **Réception des positions** : lots, retards, doublons et désordre acceptés, valeurs impossibles refusées une par une.
- **Trajets** : découpage automatique, distance mesurée sur les routes d'OpenAfricaMaps, lieux nommés, rejeu, excès de vitesse.
- **Zones** : cercle, contour, quartier, temps de trajet ; alertes d'entrée et de sortie sans rebond.
- **Flotte** : véhicules, chauffeurs, affectations, documents et rappels, incidents, fichiers joints, statistiques, export CSV.
- **Organisations** : isolation dans le code et dans la base, quatre rôles, invitations, journal.
- **Démonstration** : deux entreprises inventées, quatorze jours de trajets sur de vraies routes, véhicules simulés nommés « Simulation ».
- Thèmes clair et sombre, téléphone, image Docker, intégration continue, wiki.

### Limites connues

- Aucun vrai boîtier GPS n'a été branché.
- Pas de passerelle pour les protocoles binaires des boîtiers du commerce.
- Trajets de tricycle et de camion posés sur les routes d'une voiture, faute de moteur dans OpenAfricaMaps.
