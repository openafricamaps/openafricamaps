# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [SemVer](https://semver.org/lang/fr/).

## [Non publié]

OpenAfricaMaps doit être à jour : le contour d'un quartier se lit par son identifiant.

### Modifié

- Les SDK Kotlin, Swift et JavaScript embarqués contiennent les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et un « i » sur un téléphone, l'icône et « © OpenStreetMap » dans la console. Un appui ouvre une fenêtre avec les sources et leurs licences, même sans réseau.
- Le contour d'un quartier se demande par son identifiant, au lieu de lire deux cents résultats de recherche.
- L'option `fetch` ajoutée pour le navigateur est retirée de la console.

## [1.0.0] - 2026-12-27

Première version.

### Ajouté

- **Applications natives** pour Android (Compose) et iOS (SwiftUI) : recherche sur la carte et en liste, par quartier, par temps de trajet et par zone dessinée au doigt, filtres, fiche avec photos, prix habituel du quartier et trajet, favoris lisibles sans réseau, messages et demandes de visite, publication en cinq étapes, trois thèmes.
- **Serveur** Ktor : recherche PostGIS, position approximative par défaut, photos redessinées sans position GPS, relecture avant publication, connexion par code SMS.
- **Console** Next.js de relecture : file d'attente, doublons, numéros cachés dans le texte, signalements, comptes, chiffres et journal.
- **Démonstration** : soixante-trois annonces inventées à de vrais endroits de Bamako, marquées « Démo », avec des images dessinées.
- Images Docker, intégration continue, wiki.

### Limites connues

- Compilée pour Android, jamais lancée sur un téléphone. L'application iOS n'a jamais été compilée : seule sa partie sans écran, EstateKit, est testée.
- Pas de notification quand l'application est fermée.
- Une seule passerelle SMS, générique, jamais essayée avec un vrai opérateur.
