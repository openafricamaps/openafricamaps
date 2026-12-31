# Sécurité

Pour signaler une faille : [`SECURITY.md`](../SECURITY.md).

## Qui voit quoi

Chaque droit est vérifié par le serveur, à chaque requête, et testé dans [`access.test.ts`](../api/test/integration/access.test.ts). Ce qu'un compte n'a pas le droit de voir répond `404`, comme s'il n'existait pas.

| | Client | Livreur | Commerçant | Équipe |
| :--- | :--- | :--- | :--- | :--- |
| Commandes | les siennes | celles qu'il porte ou a portées | celles de son commerce | toutes |
| Code de remise | oui | **jamais** | non | non |
| Numéro du client | | pendant la livraison | pendant la commande | oui |
| Numéro du livreur | pendant la livraison | | pendant la commande | oui |
| Adresse exacte et consigne | oui | de l'acceptation à la remise | non : le quartier seulement | oui |
| Position du livreur | pendant sa livraison | la sienne | pendant sa commande | en service |

Le temps réel suit la même règle : le serveur range chaque appareil d'après son compte, et envoie à chacun sa propre vue de la commande.

## Ce que le téléphone ne décide pas

- **Les montants.** Il renvoie l'identifiant d'un prix gardé sur le serveur. Les prix des produits sont relus dans la base à la commande.
- **La distance.** Elle vient d'OpenAfricaMaps, demandée par l'API.
- **L'état d'une commande.** Chaque passage est vérifié, ligne verrouillée. Deux livreurs qui acceptent ensemble : un seul la prend.
- **La remise.** Le code est comparé à temps constant. Cinq erreurs bloquent cinq minutes.

## Protections

| Risque | Réponse |
| :--- | :--- |
| Essais de mots de passe | 10 par minute, par adresse et par numéro ; 100 par minute et par adresse, tous numéros confondus. Les connexions faites par la console partagent l'adresse de son serveur |
| Requêtes en rafale | 240 par minute et par personne, 40 messages en 10 s en temps réel |
| Entrées piégées | Validation Zod partout, requêtes SQL paramétrées, corps de 64 Ko au plus |
| Photo piégée | Format vérifié, 40 millions de points au plus, image réécrite. Ni script, ni position GPS ne restent |
| Script injecté dans la console | Politique de contenu avec nonce, cookies illisibles par la page |
| Page piégée dans un cadre | `frame-ancestors 'none'` |
| Appel depuis un autre site | Origines listées dans `CORS_ORIGINS`, cookies `sameSite=lax` |
| Jeton long volé | Échangé une seule fois. Un second usage ferme la connexion |
| Demande envoyée deux fois | Une seule commande par prix annoncé, étapes sans effet la seconde fois |

## Données personnelles

- Les positions d'un livreur sont gardées **trente jours**, puis effacées. Elles ne sont mesurées que pendant son service.
- Les numéros disparaissent des écrans quand la commande est finie, sauf pour l'équipe.
- Le journal retient qui a validé, suspendu, annulé ou changé un tarif, et quand.
- Les adresses et les trajets passent par **votre** serveur OpenAfricaMaps. Aucun autre service ne les reçoit.

Il n'y a pas d'écran pour effacer son compte. Avant d'ouvrir au public, prévoyez-le et vérifiez la loi de votre pays sur les données personnelles.

## Clés d'OpenAfricaMaps

| Clé | Où | Lisible par tous |
| :--- | :--- | :--- |
| Privée | `api/.env` | non |
| Publique | Console et application | oui : limitez-la à votre domaine et à votre application |

## Avant d'ouvrir

- [ ] `JWT_SECRET` neuf, mot de passe de la base changé
- [ ] `https` partout, `COOKIE_SECURE=true`
- [ ] `CORS_ORIGINS` avec vos seules adresses
- [ ] `TRUST_PROXY` au nombre réel de proxys
- [ ] Aucun `db:seed`, `RATE_LIMIT_FACTOR` absent
- [ ] Clé publique d'OpenAfricaMaps limitée
- [ ] Sauvegarde de la base, et une restauration essayée
