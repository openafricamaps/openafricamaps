# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [Semantic Versioning](https://semver.org/lang/fr/).

## [Non publié]

### Modifié

- Le SDK JavaScript embarqué contient les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et « © OpenStreetMap » restent affichés. Un appui ouvre une fenêtre avec les sources et leurs licences.

### Corrigé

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
