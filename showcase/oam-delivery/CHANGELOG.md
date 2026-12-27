# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), et les numéros suivent [SemVer](https://semver.org/lang/fr/).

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
