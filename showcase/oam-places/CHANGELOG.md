# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [Semantic Versioning](https://semver.org/lang/fr/).

## [Non publié]

### Ajouté

- L'accueil montre la carte de la ville, avec les plus grands quartiers à leur place. Un appui ouvre le quartier.
- L'accueil propose des lieux ouverts en ce moment, et montre ce qu'on trouve dans chaque quartier.
- Chaque famille de lieux a sa couleur et son icône, les mêmes dans les listes, les fiches, l'administration et sur la carte.
- Les horaires d'une fiche se lisent aussi en barres, avec l'heure qu'il est.

### Modifié

- Sans filtre, la carte s'ouvre de plus près : les repères du centre-ville ne s'entassent plus.

- Le guide s'ouvre en clair, quel que soit le réglage de l'appareil. Le thème sombre se choisit dans le menu du compte.
- Nouvelle présentation : une seule police, des titres plus fins et plus petits, des fonds clairs, une seule couleur d'action, et un motif inspiré du bogolan.
- Les tableaux, cartes, champs, étiquettes et messages viennent de shadcn/ui.
- Le SDK JavaScript embarqué contient les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et « © OpenStreetMap » restent affichés. Un appui ouvre une fenêtre avec les sources et leurs licences.

### Corrigé

- Les boutons bleus restent lisibles sous la souris.
- La carte d'une fiche se cadre sur le trajet, même demandé avant qu'elle soit prête.
- Le menu du compte s'ouvre : il faisait échouer la page, et avec elle la connexion, la déconnexion et le choix du thème.
- Les pages « Lieux » et « Personnes » de l'administration ne débordent plus sur un téléphone.
- L'image Docker se construit aussi sur une connexion lente : six téléchargements à la fois, et un cache pour reprendre après une coupure.

## [1.0.0] - 2026-12-26

Première version.

### Ajouté

- Carte et liste synchronisées, recherche par nom, rubrique, quartier et position, filtre « ouvert maintenant ».
- Fiche de lieu : adresse par repère, Plus Code, horaires, lieux voisins, itinéraire à moto ou en voiture, partage.
- Contributions : ajout avec détection des doublons, correction, signalement, suivi.
- Administration : file de modération, lieux, personnes et rôles, statistiques, journal.
- Réunion des lieux d'OpenAfricaMaps et de la base locale, avec un fonctionnement réduit quand le service est en panne.
- Thèmes clair et sombre.
