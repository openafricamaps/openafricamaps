# Déploiement

## Ce qu'il faut

- Un serveur avec Docker, et un nom de domaine pour l'API et un pour la console.
- Un proxy qui parle `https` et laisse passer les WebSocket.
- Un serveur OpenAfricaMaps joignable par ce serveur **et** par les téléphones.

## Lancer les conteneurs

Préparez `api/.env` : un vrai `JWT_SECRET`, pas de `SEED_PASSWORD`, `TRUST_PROXY=1` derrière un proxy, et l'adresse de la console dans `CORS_ORIGINS`. Puis un `.env` à la racine :

```bash
DB_PASSWORD=un-long-mot-de-passe
DOCKER_OAM_URL=https://cartes.exemple.org/v1
OAM_PUBLIC_URL=https://cartes.exemple.org/v1
OAM_PUBLIC_KEY=la-cle-publique
API_PUBLIC_URL=https://api.exemple.org
COOKIE_SECURE=true
```

```bash
docker compose --profile app up -d --build
```

Au démarrage, l'API met sa base à jour et ajoute les tarifs de départ. **Ne lancez jamais `db:seed` en ligne** : il crée des comptes au mot de passe connu.

## Le premier compte de l'équipe

```bash
export ADMIN_NAME='Aminata Keïta' ADMIN_PHONE='70000000'
read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
docker compose --profile app run --rm -e ADMIN_NAME -e ADMIN_PHONE -e ADMIN_PASSWORD api node dist/create-admin.js
```

Douze caractères au moins. Le mot de passe passe par l'environnement pour ne pas rester dans l'historique. Réglez ensuite les **Tarifs** dans la console.

Ces deux étapes ont été essayées le 27 décembre 2026, sur une base neuve et sous Docker 29 : tables et tarifs créés au démarrage, connexion du premier compte, prix d'un colis calculé avec OpenAfricaMaps. Sans proxy ni `https`.

## Le proxy

Avec Caddy, certificats et WebSocket compris :

```text
api.exemple.org {
  reverse_proxy 127.0.0.1:4300
}
marche.exemple.org {
  reverse_proxy 127.0.0.1:4301
}
```

Les ports 4300, 4301 et celui de la base n'écoutent que sur la machine : seul le proxy est ouvert. `BIND_ADDRESS` change cela, pour un essai.

## L'application

Changez d'abord l'identifiant `org.openafricamaps.oam_delivery` pour le vôtre, dans `mobile/android/app/build.gradle.kts` et dans le projet Xcode.

### Android

Créez votre clé de signature, puis remplacez dans `build.gradle.kts` la ligne `signingConfigs.getByName("debug")` : la clé d'essai ne permet aucune publication. La [page de Flutter](https://docs.flutter.dev/deployment/android#sign-the-app) donne les étapes. `key.properties` est déjà ignoré par git.

```bash
cd mobile
flutter build appbundle \
  --dart-define=API_URL=https://api.exemple.org \
  --dart-define=OAM_URL=https://cartes.exemple.org/v1 \
  --dart-define=OAM_KEY=la-cle-publique
```

Une version publiée refuse `http`. Google demande aussi une explication pour la localisation écran éteint : un livreur en service est suivi par ses clients, avec une notification permanente, et seulement pendant son service. Depuis Android 13, l'application demande l'accord d'afficher cette notification à la prise de service ; un refus ne coupe pas le suivi.

### iOS

Il faut un Mac, Xcode et un compte Apple. `Info.plist` porte déjà les textes des autorisations et les modes d'arrière-plan. **Rien n'a été compilé pour iOS dans ce projet.**

### Web

La version web sert à montrer l'application. Elle garde les jetons dans le navigateur, et ne suit pas un livreur écran éteint. Ne la donnez pas à de vrais livreurs.

## Sauvegarder

```bash
docker compose exec db pg_dump -U oam_delivery -Fc oam_delivery > oam-delivery.dump
```

Essayez la restauration une fois, avant d'en avoir besoin.

## Surveiller

- `GET /health` répond 200 quand l'API et sa base vont bien. Les conteneurs s'en servent.
- Une ligne `matrix :`, `eta :` ou `optimize :` dans le journal de l'API : OpenAfricaMaps est lent, absent, ou son quota est dépassé.
- Dans la console, **Commandes** montre celles qui n'ont pas de livreur.

## Plusieurs serveurs

L'API est prévue pour un seul serveur. Une ville y tient à l'aise. Pour en lancer plusieurs :

1. le temps réel demande l'adaptateur Redis de Socket.IO ;
2. la limite de débit demande une mémoire partagée ;
3. le calcul d'une tournée est mis en file dans la mémoire : deux serveurs pourraient calculer la même, et la dernière écrite gagne.

La recherche de livreurs et l'acceptation restent justes : la base les arbitre.
