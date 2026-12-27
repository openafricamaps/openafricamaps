# Sécurité

Pour signaler une faille, voir [SECURITY.md](../SECURITY.md).

## La frontière entre deux organisations

| Couche | Protection |
| :--- | :--- |
| Modèles | Chaque lecture est limitée à l'organisation courante. Sans organisation, rien n'est lu |
| Base | L'organisation est dans les clés étrangères |
| Pages | Un identifiant d'ailleurs donne 404, pas 403 : il ne dit même pas qu'il existe |
| Fichiers | Servis par l'application, après la même vérification |
| Direct | Un canal privé par organisation |
| Tâches | Elles reçoivent l'organisation, et le contexte est remis à zéro entre deux tâches |

`IsolationTest` ouvre chaque page et appelle chaque action avec les identifiants d'une autre organisation.

## Les déplacements sont des données personnelles

Une position dit où se trouve un chauffeur. Elle est gardée 180 jours par défaut, de 30 à 730 au choix de l'organisation, puis effacée chaque nuit. Les distances et les lieux des trajets restent.

Celui qui déploie doit prévenir les chauffeurs, et respecter la loi de son pays. Au Mali, l'autorité est l'APDP.

Les noms de lieux et les tracés sont demandés à **votre** serveur OpenAfricaMaps. Il reçoit des points, jamais un nom de véhicule, de chauffeur ou d'organisation.

## Ce qui entre

- **Positions** : types et bornes vérifiés, cinq cents par lot, 120 demandes par minute et par boîtier, 1 200 par adresse.
- **Fichiers** : cinq par envoi, 8 Mo chacun. Le type est lu **dans le fichier** : un script nommé `photo.jpg` est refusé. Rangés hors du site public, sous un nom au hasard.
- **Contours** : PostGIS répare un contour qui se croise, et refuse une surface vide ou démesurée.
- **CSV** : une cellule qui commence par `=`, `+`, `-` ou `@` est neutralisée, pour qu'un tableur ne l'exécute pas.

## Ce qui sort

La politique de contenu n'accepte que le site, le serveur de cartes et le direct. Les scripts portent un numéro à usage unique. Deux exceptions, à connaître :

- `unsafe-eval` pour les scripts : Alpine, que Livewire et Flux utilisent, évalue ses expressions ainsi ;
- `unsafe-inline` pour les styles : le SDK écrit la hauteur de la carte dans la page.

Aucun fichier ne vient d'un site tiers : polices, scripts et moteur de carte sont servis par l'application.

## Avant d'ouvrir au public

- [ ] `APP_ENV=production`, `APP_DEBUG=false`, une `APP_KEY` à vous
- [ ] Mot de passe de la base et `REVERB_APP_SECRET` changés
- [ ] Tout en https, `SESSION_SECURE_COOKIE=true`, `TRUSTED_PROXIES` réglé
- [ ] `REVERB_ALLOWED_ORIGINS` limité à votre site
- [ ] `OAM_PUBLIC_KEY` limitée à votre site dans OpenAfricaMaps
- [ ] Pas de `db:seed`
- [ ] Sauvegarde de la base **et** des fichiers joints

## Ce qui n'est pas fait

Pas de seconde étape de connexion. Pas de chiffrement des positions dans la base : chiffrez le disque. Aucun audit extérieur n'a eu lieu.
