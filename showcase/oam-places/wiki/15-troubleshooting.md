# 15. Dépannage

## « Configuration incorrecte, voir .env.example »

La suite du message nomme la variable. Le plus souvent, `BETTER_AUTH_SECRET` est vide.

## « PostgreSQL ne répond pas », ou `ECONNREFUSED 127.0.0.1:5541`

```bash
pnpm db:up
docker compose ps
```

Si le port est pris, changez-le dans `docker-compose.yml` et dans `DATABASE_URL`.

## « Le service de cartes ne répond pas »

```bash
curl http://localhost:3005/v1/health
```

- **Pas de réponse** : le serveur OpenAfricaMaps est arrêté, ou `OAM_URL` est faux. L'adresse doit finir par `/v1`.
- **Une réponse** : attendez quelques secondes, puis réessayez. Le guide fait une pause après un échec.
- **Dans Docker** : `localhost` désigne le conteneur. Voir [Déploiement](13-deployment.md#avec-docker).

## La carte reste vide, mais la liste marche

Le navigateur n'atteint pas `OAM_PUBLIC_URL`, ou la clé publique refuse ce domaine. Ouvrez la console : une ligne « Content Security Policy » veut dire que l'adresse de la carte n'est pas celle de la configuration. Relancez le serveur après l'avoir changée.

## Le sommaire est vide, ou à zéro

L'index n'est pas encore calculé. Il se lance après une visite de l'accueil et prend une quinzaine de secondes. Rechargez ensuite. S'il reste vide, cherchez « Index du guide non recalculé » dans la sortie du serveur.

## La connexion échoue sans raison visible

- L'adresse ouverte doit être exactement `APP_URL`. `127.0.0.1` et `localhost` sont deux adresses.
- Après six essais en une minute, il faut attendre.
- « Ce compte est suspendu » : l'administration peut le rétablir.

## « Ouvert maintenant » ne montre presque rien

C'est l'état des données : 3 % des lieux de Bamako ont leurs horaires. Voir la [page 6](06-openafricamaps-integration.md#4-presque-aucun-horaire).

## Aucun itinéraire

Le serveur OpenAfricaMaps doit avoir un moteur de calcul pour la moto ou la voiture. `GET /v1/capabilities` donne les modes installés ; la fiche ne propose que ceux-là.

## `pnpm install` échoue sur le SDK

Le fichier `vendor/openafricamaps-sdk-1.0.0.tgz` doit être présent. Sous Windows, vérifiez que `package.json` contient `file:vendor/…` avec une barre oblique : `pnpm add` peut écrire une barre inversée, que Linux ne lit pas.

## Les parcours ne trouvent pas le navigateur

`pnpm exec playwright install chromium`, ou `E2E_BROWSER=chrome`.

## Les parcours affichent une ancienne version

Ils utilisent le site construit. Relancez `pnpm build`.
