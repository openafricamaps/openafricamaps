# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [SemVer](https://semver.org/lang/fr/).

## [Non publié]

OpenAfricaMaps doit être à jour : le recalage des trajets avec deux positions dans la même seconde est corrigé côté serveur.

### Modifié

- Le SDK JavaScript embarqué contient les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et un « i » sur un téléphone, l'icône et « © OpenStreetMap » dans un navigateur. Un appui ouvre une fenêtre avec les sources et leurs licences, même sans réseau.
- Les heures des positions partent toujours avec la trace, et l'option `fetch` ajoutée pour le navigateur est retirée.

### Corrigé

- L'image Docker de l'API ne télécharge plus ses paquets deux fois : la dernière étape les prend dans le cache.
- Sur un téléphone, les crédits de la carte s'étiraient sur toute la largeur et passaient sous le lumignon. Ils sont à droite, entiers.

## [1.0.0] - 2026-12-26

Première version.

### Ajouté

- **Application** pour le client et le chauffeur : recherche par nom, repère ou point sur la carte, prix avant la commande, suivi en direct, guidage vocal, revenus, historique, thèmes clair et sombre.
- **API** : devis, courses en machine à états, appel des chauffeurs les plus proches en temps, distance recalée sur les routes, temps réel, jetons renouvelés.
- **Console** : ville en direct, courses et trajets, dossiers, véhicules, comptes, tarifs essayés avant d'être enregistrés, statistiques, journal.
- **Démonstration** : version web de l'application, données fictives, chauffeurs et clients simulés, toujours nommés « Simulation ».
- Positions gardées pendant une coupure, puis renvoyées sans doublon.
- Ville enregistrée dans le téléphone, pour la carte et la recherche sans réseau.
- Images Docker, intégration continue, wiki.
- Construction Android vérifiée sous Windows, malgré la limite de 260 caractères des chemins.

### Limites connues

- L'application a été construite pour Android, mais n'a pas tourné sur un téléphone.
- Pas de suivi en arrière-plan, de notification, ni de réinitialisation du mot de passe.
