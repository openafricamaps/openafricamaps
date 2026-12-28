# Fonctionnalités

## Le client

**S'inscrire.** Un nom, un numéro, un mot de passe. L'écran dit que le numéro n'est pas vérifié.

**Dire où l'on est.** Le téléphone donne la position. Si la personne refuse, ou s'il ne trouve rien, l'application le dit et propose de poser le point de départ sur la carte.

**Dire où l'on va**, de trois façons :

- par un nom : « Marché de Médine », « Hôpital Gabriel Touré » ;
- par un repère, que la recherche connaît aussi ;
- en posant le point : la carte glisse sous une épingle fixe, l'adresse suit.

Chaque lieu s'affiche avec son quartier, son repère et son Plus Code. Une note aide le chauffeur : « le portail bleu, à côté de la boutique ».

**Voir le prix avant.** Moto et taxi côte à côte, avec le prix, l'attente, la distance et la durée. Le prix tient dix minutes.

**Suivre.** Pendant la recherche, le lumignon clignote. Puis viennent le nom, la note, le véhicule et sa plaque, le numéro à appeler, et le chauffeur qui avance sur la carte. On peut annuler jusqu'à ce que la course parte.

**Payer et noter.** En espèces. Le reçu détaille le prix ; on note de une à cinq étoiles. L'historique garde tout.

## Le chauffeur

**Le dossier.** Permis, véhicule, plaque. L'administration valide ou refuse, avec une raison que le chauffeur lit. Changer de véhicule renvoie le dossier en validation.

**Le lumignon.** Allumé, on est appelé ; éteint, on se repose. C'est le grand bouton de l'écran.

**La demande.** Vingt secondes pour répondre : le prix, le temps jusqu'au client, le départ, l'arrivée. Une voix la lit.

**La route.** Le guidage mène au client, puis à la destination : manœuvre en grand, voix, recalcul si l'on quitte le trajet. Un bouton coupe la voix. Quatre gestes suffisent : je suis arrivé, le client est à bord, terminer, encaisser.

« Je suis arrivé » demande d'être à moins de 400 m du départ. Si le client ne vient pas, le chauffeur peut repartir après trois minutes.

**Les revenus.** Par semaine, jour par jour. Il n'y a pas de commission : ce que le client paie est ce que le chauffeur gagne.

## Le central

| Page | Ce qu'on y fait |
| :--- | :--- |
| En direct | La ville, les chauffeurs allumés, les courses en route, ce qui attend une décision |
| Courses | Chercher, filtrer, ouvrir : trajet prévu et trajet roulé sur la carte, prix détaillé, appels, annulation |
| Chauffeurs | Valider, refuser, suspendre, rétablir |
| Véhicules | Le parc, par type, avec les plaques |
| Comptes | Clients, chauffeurs, administration ; suspendre |
| Tarifs | Régler, et voir l'effet sur un trajet au choix, de jour ou de nuit, avant d'enregistrer |
| Statistiques | Courses, revenus, heures et quartiers, calculés dans la base |
| Journal | Chaque décision, son auteur, sa date |

## Le prix

```text
prise en charge + kilomètres × prix + minutes × prix
  → majoration de nuit, de 22 h à 5 h
  → minimum
  → arrondi aux 50 F supérieurs
```

| | Prise en charge | Kilomètre | Minute | Minimum | Nuit |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Moto | 250 F | 100 F | 10 F | 500 F | +25 % |
| Taxi | 500 F | 225 F | 25 F | 1 000 F | +25 % |

Ce sont des valeurs de départ, à régler dans la console.

À l'arrivée, le serveur refait le calcul avec la distance réellement roulée, et la durée annoncée : un embouteillage ne coûte rien au client. Le prix final ne dépasse jamais le prix annoncé de plus de 20 %.

## Quand le réseau tombe

- **Le chauffeur roule** : ses positions restent dans le téléphone, même s'il ferme l'application, et partent au retour. Jusqu'à trois heures de route.
- **Le client attend** : un bandeau dit que l'écran n'est plus à jour. Au retour, l'application relit la course.
- **On commande** : la commande échoue tout de suite et le dit. Elle ne part jamais seule plus tard.
- **On cherche un lieu** : avec la ville enregistrée dans « Compte », la carte et la recherche marchent sans réseau. *Écrit et construit, jamais essayé sur un téléphone.*

## Limites

- **À peine essayée sur un téléphone.** La connexion, la carte, le trajet, le prix, la commande et l'annulation ont marché sur un Samsung Galaxy A16. Une course entière n'a été faite que dans un navigateur. Rien n'a tourné sur un iPhone.
- **Pas de suivi en arrière-plan.** Le chauffeur doit garder l'application ouverte ; l'écran reste allumé pendant la course. Sinon les positions s'arrêtent, et il n'est plus appelé après 90 secondes.
- **Pas de notification.** Une demande n'arrive que si l'application est ouverte.
- **Pas de réinitialisation du mot de passe**, ni de vérification du numéro.
- **Pas de paiement mobile.** L'application le dit et n'en simule pas.
- **Une seule langue**, le français.
