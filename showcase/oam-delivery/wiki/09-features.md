# Fonctions

## Le client

**Le marché.** Commerces ouverts d'abord, en liste ou sur la carte, par type ou par recherche de plat. Tout se regarde sans compte. Une fois l'adresse choisie, chaque commerce dit s'il livre jusque-là.

**L'adresse.** Quatre façons : ma position, une recherche, un point sur la carte, le carnet. L'application affiche ce qu'elle a compris (« à côté de Pharmacie Da, Bolibana ») et propose une consigne écrite pour le livreur. Un commerce ne livre que dans sa zone.

**Le prix.** Affiché avant la commande, avec la distance et le détail : départ, kilomètres, produits. Il est valable dix minutes. Passé ce délai, ou si un produit a changé de prix, l'application redemande au lieu de facturer autre chose.

**Les colis et les marchandises.** Départ, arrivée, taille, contenu, destinataire, et qui paie. Les tailles sont dites avec des mots, parce que personne n'a de balance :

| Taille | Jusqu'à | Véhicule le moins cher |
| :--- | ---: | :--- |
| Petit | 5 kg | Moto |
| Moyen | 20 kg | Moto |
| Gros | 100 kg | Voiture |
| Encombrant | 500 kg | Tricycle |
| Chargement | 1 500 kg | Camion |

**Le suivi.** L'étape, l'heure prévue, le nombre d'arrêts avant vous, la position du livreur, son numéro pendant la livraison. Et **quatre chiffres**, à dire au livreur quand la commande est en main.

## Le livreur

**En service.** Un interrupteur. Il demande un dossier validé et une position récente.

**Recevoir des courses.** Une proposition s'affiche vingt secondes, avec le bord d'une cuvette qui se vide. Le tableau montre aussi tout ce qui est à prendre autour. On voit le quartier d'arrivée, pas l'adresse, tant qu'on n'a pas accepté.

**La tournée.** Les arrêts dans l'ordre à suivre, les espèces à recevoir à chacun. Plusieurs commandes du même commerce font un seul arrêt.

**Le guidage.** Flèche, distance et rue, annonces à voix haute, nouveau trajet si on s'écarte. La voix se coupe d'un bouton et ce choix est gardé.

**La remise.** Le client dit son code. Cinq erreurs bloquent cinq minutes. Personne à la porte : après cinq minutes d'attente, le livreur peut rapporter la commande, avec une raison.

**Les gains.** Quatorze jours, et l'argent des produits à remettre à chaque commerce. Le livreur garde tous les frais de livraison : le projet ne prend pas de commission.

## Le commerçant

**Le comptoir** est fait pour un écran posé à deux mètres : le numéro en très grand, les plats, le temps qui passe. Une commande sans réponse au bout de dix minutes est refusée seule. Un son court annonce une commande, et se coupe.

**L'établissement.** Position sur la carte, horaires par jour (y compris après minuit), temps de préparation, et une zone dite en minutes de moto : OpenAfricaMaps la dessine d'après les rues.

**Les produits.** Prix, poids, rayon, photo, en vente ou épuisé. Sans photo, l'illustration du projet reste.

**Les ventes.** Par jour, par heure, par produit, et l'argent encore chez les livreurs. **Reçu** ferme le compte d'une commande.

## L'équipe

Commandes en direct sur la carte, dossiers de commerces et de livreurs à valider, comptes à suspendre, tarifs, chiffres sur 7 ou 30 jours, et un journal de tout ce que l'équipe a fait. Un refus demande une raison : la personne la lira.

## Les états de chaque écran

| État | Ce qu'on voit |
| :--- | :--- |
| Chargement | La forme de l'écran, en gris. Pas de page blanche |
| Vide | Ce qui manque et ce qu'on peut faire |
| Erreur | La raison, avec **Réessayer** |
| Hors connexion | La dernière réponse connue, avec son heure |

## Démo et simulation

- **« Démo »** : un compte, un commerce ou une commande créés par `pnpm db:seed`.
- **« Simulation »** : une position qui n'est pas mesurée. Dans l'application, le bouton de simulation n'apparaît que pour les comptes de démonstration. `pnpm simulate` met en ligne des livreurs simulés, nommés comme tels chez le client et dans la console.

## Limites

- **Pas de notification** quand l'application est fermée. Il faut un compte chez Google et Apple. Un livreur en service garde l'application ouverte.
- **Pas de paiement mobile**, et aucun bouton qui le laisse croire.
- **Pas de réinitialisation du mot de passe** : elle demande un envoi de SMS. L'équipe ne peut pas non plus le lire.
- **Le trafic en temps réel n'existe pas** dans OpenAfricaMaps. Les heures sont celles d'une route dégagée.
- **Tricycle et camion** : ce serveur de cartes n'a pas de moteur pour eux. Le trajet est celui d'une voiture, et l'écran l'écrit. Il peut passer par une rue interdite aux gros véhicules.
- **Pas de carte hors connexion** dans cette application. Le SDK sait le faire ; OAM-Ride, un autre projet du Showcase, le montre.
- **Le retour d'une commande** au commerce n'est pas suivi : l'application la ferme, le livreur la rapporte.
- **En français seulement.** La police n'a pas toutes les lettres du bambara.
