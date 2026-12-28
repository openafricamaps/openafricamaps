# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [SemVer](https://semver.org/lang/fr/).

## [Non publié]

OpenAfricaMaps doit être à jour : un serveur plus ancien ignore `before`, et la tournée est alors rangée à vol d'oiseau.

### Modifié

- Les SDK Flutter et JavaScript embarqués contiennent les corrections d'OpenAfricaMaps.
- Les crédits de la carte ne disparaissent plus : l'icône OpenAfricaMaps et un « i » sur un téléphone, l'icône et « © OpenStreetMap » dans la console. Un appui ouvre une fenêtre avec les sources et leurs licences, même sans réseau.
- `optimize` reçoit l'ordre imposé entre un commerce et ses clients. Une tournée n'a donc plus la méthode `matrix`, seulement `optimize` ou `distance`.
- L'option `fetch` ajoutée pour le navigateur est retirée de la console.

### Corrigé

- L'image Docker de l'API ne télécharge plus ses paquets deux fois : la dernière étape les prend dans le cache.

## [1.0.0] - 2026-12-27

Première version.

### Ajouté

- **Application** pour le client et le livreur : marché en liste et sur la carte, panier, adresses avec repère et consigne, colis et marchandises, suivi en direct, tournée, guidage vocal, code de remise, gains, trois thèmes.
- **API** : prix calculés sur le vrai trajet, commandes à deux états, recherche de livreurs par vagues, tournées rangées avec OpenAfricaMaps, temps réel, jetons renouvelés, photos réécrites.
- **Console** : comptoir, produits, établissement et ventes pour le commerçant ; dossiers, commandes, comptes, tarifs, chiffres et journal pour l'équipe.
- **Réseau faible** : étapes du livreur gardées sur le téléphone, positions renvoyées sans doublon, dernière réponse affichée avec son heure.
- **Démonstration** : version web de l'application, données fictives nommées « Démo », trajets et livreurs simulés nommés « Simulation ».
- Trente et une illustrations dessinées pour le projet, sans photo.
- Images Docker, intégration continue, wiki.

### Limites connues

- Compilée pour Android, jamais lancée sur un téléphone. Jamais compilée pour iOS.
- Pas de notification application fermée, ni de réinitialisation du mot de passe.
- Trajets de tricycle et de camion calculés pour une voiture, faute de moteur dans OpenAfricaMaps.
