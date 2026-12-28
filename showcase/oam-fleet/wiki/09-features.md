# Fonctionnalités

## En direct

La flotte sur la carte et dans la liste. Cinq états, chacun avec sa forme :

| État | Signe | Règle |
| :--- | :--- | :--- |
| Roule | flèche, tournée vers le cap | 5 km/h ou plus |
| Au ralenti | anneau | sous 5 km/h, contact mis |
| Arrêté | carré | sous 5 km/h, contact coupé ou inconnu |
| Sans nouvelles | cercle barré | rien depuis 15 minutes en route (réglable), ou 24 heures garé |
| Jamais vu | rien sur la carte | aucun boîtier, ou aucun envoi |

On cherche par nom, plaque, chauffeur ou quartier, et on filtre par état. « Suivre » garde un véhicule au centre. Le véhicule choisi montre sa journée : trajets, distance et conduite.

**Au plus près** : cherchez une adresse ou touchez la carte, les véhicules se rangent par durée de trajet. Ceux qui sont sans nouvelles n'y sont pas.

## Historique

Un véhicule, un jour. Les trajets, leurs lieux, leur distance, la conduite et les pauses, puis le rejeu à 30, 60 ou 300 fois la vitesse. La lecture saute les heures garées. La vitesse du moment est affichée. Ce qui dépasse la limite est rouge, sur la carte aussi.

Le tracé suit les routes. S'il vient du GPS, la ligne le dit et donne la raison.

## Zones

| Façon | Pour |
| :--- | :--- |
| **Cercle** | Un dépôt, un client. De 50 m à 50 km |
| **Contour** | Une forme quelconque, point par point |
| **Quartier** | Le contour d'OpenStreetMap |
| **Temps de trajet** | Ce qu'on atteint en voiture, de 5 à 45 minutes |

Une zone surveille toute la flotte ou les véhicules choisis, à l'entrée, à la sortie ou les deux. Sans souris, « Prendre le milieu de la carte » pose le point.

Autour du bord, une bande de 15 à 40 mètres, selon la précision du GPS, ne décide rien : un véhicule garé sur la limite ne fait pas une alerte à chaque position.

## Alertes

| Alerte | Quand |
| :--- | :--- |
| Entrée, sortie | Un véhicule passe le bord d'une zone |
| Vitesse | Deux positions de suite à plus de 5 km/h au-dessus de la limite. Une alerte par excès |
| Silence | Il roulait, et ne parle plus. Un véhicule garé peut dormir |
| Échéance | Un document expire dans trente jours, dans sept jours, aujourd'hui |

Chaque alerte se traite, une par une ou toutes ensemble, et mène au trajet.

## Incidents

Panne, accident, vol, agression, contravention : un numéro, une gravité, un lieu, le chauffeur du moment, des photos. L'équipe écrit ce qu'elle fait, l'état passe d'ouvert à en cours puis clos, et rien ne s'efface.

## Véhicules, chauffeurs, documents

La fiche d'un véhicule montre ses derniers trajets, ses quatorze derniers jours, son chauffeur, son boîtier, ses documents et ses alertes. Un véhicule se retire de la flotte sans perdre son passé. Affecter un chauffeur le libère de son ancien véhicule.

## Statistiques

Kilomètres, conduite, trajets et excès sur 7, 30 ou 90 jours, comparés à la période d'avant. Un tableau par véhicule, et son export CSV.

## Équipe et organisation

Quatre rôles, invitations par lien, suspension immédiate. Un journal garde qui a changé quoi. Voir [l'authentification](10-authentication.md).

## Démonstration

`migrate --seed` crée deux entreprises inventées. L'écran le dit en permanence : « Démonstration : véhicules, personnes et trajets sont inventés. » Les trajets suivent de vraies routes, enregistrées une fois auprès d'OpenAfricaMaps dans `database/seeders/data/roads.json`. `php artisan fleet:simulate` fait rouler les véhicules, et leur boîtier porte la marque « Simulation ».

## Limites

- **Aucun vrai boîtier n'a été branché.** Un boîtier qui parle HTTP et JSON convient. Un protocole binaire (Teltonika, Queclink, Concox) demande une passerelle, qui n'est pas fournie : [Traccar](https://www.traccar.org) sait recevoir ces protocoles et transmettre du JSON, dans un format à adapter au nôtre.
- Pas d'application pour le chauffeur.
- Pas d'alerte par SMS ni par notification. Les échéances et les alertes se lisent dans l'écran.
- Pas de carburant, d'entretien programmé ni de facturation.
- La distance d'un camion ou d'un tricycle suit les routes d'une voiture : OpenAfricaMaps n'a pas encore de moteur pour eux sur le serveur essayé.
- Une adresse e-mail appartient à une seule organisation.
