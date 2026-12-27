# Déploiement

## Ce qu'il faut

- Un serveur avec Docker, 1 Go de mémoire libre, et deux noms de domaine : le serveur et la console.
- Un proxy qui parle `https`.
- Un serveur OpenAfricaMaps joignable par ce serveur **et** par les téléphones.
- Une passerelle SMS.

## Lancer les conteneurs

`server/.env`, avec un `APP_SECRET` donné par `openssl rand -hex 32` et une clé secrète d'OpenAfricaMaps qui a le droit `routing` :

```bash
ESTATE_ENV=production
APP_SECRET=votre-secret
OAM_API_KEY=votre-cle-secrete
SMS_MODE=http
SMS_URL=https://sms.exemple.org/send
SMS_TOKEN=votre-jeton
TRUST_PROXY=true
```

Un commentaire se met sur sa propre ligne, jamais après une valeur. Puis `.env` à la racine :

```bash
DB_PASSWORD=un-long-mot-de-passe
DOCKER_OAM_URL=https://cartes.exemple.org/v1
API_PUBLIC_URL=https://api.exemple.org
OAM_PUBLIC_URL=https://cartes.exemple.org/v1
OAM_PUBLIC_KEY=la-cle-publique
COOKIE_SECURE=true
```

```bash
docker compose --profile app up -d --build
```

Les tables se créent au démarrage. **Ne lancez pas `demo`** : le serveur le refuse en production, sauf avec `ALLOW_DEMO=true`.

## Le premier administrateur

Inscrivez-vous dans l'application avec votre numéro, puis :

```bash
docker compose exec server bin/oam-estate-server admin 70123456
```

Entrez dans la console avec le même numéro. Vous pourrez y nommer les autres.

Essayé le 27 décembre 2026 sur une base neuve, sous Docker : refus de démarrer sans passerelle, code reçu par une fausse passerelle, premier compte nommé, trajet calculé avec OpenAfricaMaps. Sans proxy ni `https`, et sans un vrai opérateur SMS.

## Le proxy

Avec Caddy, certificats compris :

```text
api.exemple.org {
  reverse_proxy 127.0.0.1:4500
}
relecture.exemple.org {
  reverse_proxy 127.0.0.1:4501
}
```

Les ports 4500, 4501 et 5545 n'écoutent que sur la machine. La console peut n'être ouverte qu'à votre équipe, par un VPN par exemple.

## La passerelle SMS

Le serveur envoie `POST {"to", "from", "text"}` avec `Authorization: Bearer`. Si la vôtre parle autrement, ajoutez une classe à côté de `HttpSmsSender` : une seule fonction, qui lève une `IOException` quand le message n'est pas parti.

## Android

Changez d'abord `applicationId` dans `android/app/build.gradle.kts` pour le vôtre. Créez une clé :

```bash
keytool -genkeypair -v -keystore estate.jks -alias estate -keyalg RSA -keysize 4096 -validity 10000
```

Puis, avec `ESTATE_KEYSTORE`, `ESTATE_KEYSTORE_PASSWORD`, `ESTATE_KEY_ALIAS` et `ESTATE_KEY_PASSWORD` dans l'environnement :

```bash
cd android
./gradlew :app:bundleRelease \
  -Pestate.api=https://api.exemple.org \
  -Pestate.maps=https://cartes.exemple.org/v1 \
  -Pestate.mapsKey=la-cle-publique
```

`assembleRelease` donne un APK par processeur, à distribuer sans magasin. Gardez la clé : sans elle, plus aucune mise à jour n'est possible.

## iOS

Il faut un Mac, Xcode 26 et un compte Apple. Mettez les adresses en `https` et votre équipe dans `ios/Local.xcconfig`, changez `PRODUCT_BUNDLE_IDENTIFIER` dans `project.yml`, puis `xcodegen` et **Product > Archive**. Rien de cela n'a été essayé.

## Sauvegarder

```bash
docker compose exec db pg_dump -U oam_estate -Fc oam_estate > estate.dump
docker run --rm -v oam-estate_photos:/data:ro -v "$PWD:/out" alpine tar czf /out/photos.tgz -C /data .
```

La base sans les photos, ou l'inverse, ne suffit pas. Gardez aussi `APP_SECRET`. Essayez la restauration une fois avant d'en avoir besoin.

## Surveiller

- `GET /health` répond 200 quand le serveur et sa base vont bien. Docker s'en sert.
- `Carte : OpenAfricaMaps refuse` dans le journal : clé sans le droit `routing`, ou quota dépassé.
- `SMS non envoyé` : personne ne peut plus se connecter.
- Dans la console, l'âge de la plus ancienne annonce à relire. C'est lui qui fait partir les annonceurs.

## Plusieurs serveurs

Le ménage et les sessions le supportent déjà. Il reste à partager le dossier des photos, et à déplacer la limite de débit vers le proxy.
