# Déploiement

## Ce qu'il faut

- Un serveur avec Docker, et un nom de domaine pour l'API et un pour la console.
- Un proxy qui parle `https` et laisse passer les WebSocket.
- Un serveur OpenAfricaMaps joignable par le serveur **et** par les téléphones, pour la carte et la recherche.

## Lancer les conteneurs

Préparez `api/.env`, avec un vrai `JWT_SECRET`, sans `SEED_PASSWORD`, et `TRUST_PROXY=1` derrière un proxy. Puis, à la racine, un `.env` pour Docker Compose :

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

L'API met sa base à jour au démarrage et ajoute les tarifs de départ : ajustez-les dans la console. **Ne lancez jamais `db:seed` en ligne** : il crée des comptes au mot de passe connu. `CORS_ORIGINS`, dans `api/.env`, doit contenir l'adresse de la console : le temps réel y passe.

## Le premier administrateur

```bash
export ADMIN_NAME='Aminata Keïta' ADMIN_PHONE='70000000'
read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
docker compose --profile app run --rm -e ADMIN_NAME -e ADMIN_PHONE -e ADMIN_PASSWORD api node dist/create-admin.js
```

Sans Docker : les mêmes variables, puis `pnpm -C api admin:create`. Le mot de passe fait douze caractères au moins. Il passe par l'environnement pour ne pas rester dans l'historique du terminal.

Tout cela a été essayé le 27 décembre 2026, sur une base neuve et sous Docker 29 : tarifs créés au démarrage, connexion du premier compte, inscription d'un client, prix d'une course calculé avec OpenAfricaMaps. Sans proxy ni `https`.

## Le proxy

Avec Caddy, tout tient en quelques lignes, certificats et WebSocket compris :

```text
api.exemple.org {
  reverse_proxy 127.0.0.1:4200
}
central.exemple.org {
  reverse_proxy 127.0.0.1:4201
}
```

Les ports 4200, 4201 et celui de la base n'écoutent que sur la machine : seul le proxy est ouvert. `BIND_ADDRESS` change cela, pour un essai.

## L'application

```bash
cd mobile
export APP_VARIANT=production
export EXPO_PUBLIC_API_URL=https://api.exemple.org
export EXPO_PUBLIC_OAM_URL=https://cartes.exemple.org/v1
export EXPO_PUBLIC_OAM_KEY=la-cle-publique
export EXPO_PUBLIC_SIMULATE= EXPO_PUBLIC_DEMO_POSITION=
pnpm prebuild:android
cd android && ./gradlew bundleRelease
```

Il vous faut votre propre clé de signature : celle que produit `prebuild` ne sert qu'au développement. Changez aussi `org.openafricamaps.ride`, dans `app.config.ts`, pour votre identifiant.

`APP_VARIANT=production` interdit `http`. Ni la version signée ni la version iOS n'ont été construites pour ce projet.

## Sauvegarder

```bash
docker compose exec db pg_dump -U oam_ride -Fc oam_ride > oam-ride.dump
```

## Surveiller

- `GET /health` répond 200 quand l’API et sa base vont bien, une erreur sinon. Les conteneurs s'en servent.
- Les journaux de l'API commencent par `[OpenAfricaMaps]` quand le service de cartes est lent ou absent.

## Plusieurs instances

L'API est prévue pour une seule instance. Une ville y tient à l'aise. Pour en lancer plusieurs, trois choses changent :

1. le temps réel : ajoutez l'adaptateur Redis de Socket.IO, pour qu'un message atteigne un appareil connecté ailleurs ;
2. la limite de débit : donnez au `ThrottlerModule` une mémoire partagée ;
3. le ménage de nuit peut tourner plusieurs fois, sans dommage.

La recherche de chauffeur et l'acceptation restent justes : la base les arbitre.
