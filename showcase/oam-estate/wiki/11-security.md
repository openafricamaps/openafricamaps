# Sécurité

## Ce qu'on protège, et comment

| Risque | Protection |
| :--- | :--- |
| Retrouver un logement dont la position est approximative | La vraie position ne sort que pour l'auteur et l'équipe. La recherche, les épingles, les alentours et les trajets n'utilisent que le point déplacé. Repère et Plus Code sont vidés |
| Recouper le décalage en regardant souvent | Il est tiré d'un HMAC de l'annonce : toujours le même |
| Collecter les numéros de téléphone | Un compte est nécessaire, et 40 numéros par heure et par adresse au plus. Aucune liste n'en contient |
| Deviner un code | Cinq essais, dix minutes, et des limites par numéro et par adresse |
| Voler la base | Jetons et codes hachés. Les numéros et les messages, eux, sont en clair : chiffrez le disque et les sauvegardes |
| Lire la position dans une photo | Le téléphone retire l'EXIF, le serveur redessine l'image |
| Envoyer un faux fichier | Seuls JPEG et PNG se lisent. La taille annoncée est vérifiée avant de réserver la mémoire. Le fichier reçu n'est jamais gardé |
| Lire l'annonce ou la conversation d'un autre | Chaque requête vérifie la personne. La réponse est 404, pas 403 |
| Changer une annonce après sa relecture | Tout changement du bien repasse en relecture |
| Injection SQL | Toutes les valeurs passent en paramètres |
| Code injecté dans la console | React échappe les textes, et une politique de contenu stricte limite les sources |
| Agir depuis un autre site avec la session de la console | Cookie `SameSite=Strict`, et actions vérifiées par Next.js |
| Écouter le réseau | `http` est refusé par la version publiée d'Android et, hors réseau local, par iOS. HSTS en production |

## Les arnaques

C'est le risque réel d'un site d'annonces. L'application n'en vient pas à bout seule :

- rien n'est en ligne sans relecture ;
- la console montre où regarder : [les doutes](09-features.md#la-relecture) ;
- chaque fiche rappelle de ne rien payer avant la visite ;
- signaler prend deux gestes, et l'annonceur ne sait pas qui l'a fait ;
- suspendre un compte retire toutes ses annonces d'un coup.

Les papiers sont **déclarés**. L'application l'écrit, et conseille un notaire.

## Vie privée

- Chercher ne demande pas de compte.
- La position du téléphone n'est demandée qu'au premier usage de « Ma position », jamais en arrière-plan.
- Les lieux personnels restent sur le téléphone. Le serveur calcule un trajet et oublie le départ.
- Le journal du serveur écrit la méthode et le chemin, sans les paramètres ni les numéros.
- On efface son compte soi-même : [ce qui disparaît](10-authentication.md#effacer-son-compte).

Une recherche de lieu et la carte envoient le texte tapé et la zone regardée au serveur OpenAfricaMaps que vous avez choisi.

## À la charge de celui qui déploie

1. `ESTATE_ENV=production`, un `APP_SECRET` à vous, gardé hors du dépôt et sauvegardé.
2. Un mot de passe de base à vous. Le port de la base n'écoute que sur la machine.
3. `https` partout, `COOKIE_SECURE=true`, et `TRUST_PROXY=true` seulement derrière un proxy qui réécrit `X-Forwarded-For`.
4. Des sauvegardes chiffrées de la base **et** des photos.
5. Une clé OpenAfricaMaps publique pour les applications, limitée à vos domaines, et une clé secrète pour le serveur.
6. La loi sur les données personnelles de votre pays. Au Mali, l'APDP.

## Ce qui n'est pas protégé

- Un annonceur peut écrire l'adresse exacte dans son texte. La relecture le voit, le serveur ne l'empêche pas.
- La limite de débit est dans la mémoire d'un seul serveur.
- Aucune vérification d'identité des agences.
- Aucun audit extérieur n'a été fait.
