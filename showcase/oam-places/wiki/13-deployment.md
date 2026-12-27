# 13. Déploiement

Il faut une base PostgreSQL avec PostGIS et `unaccent`, un accès à OpenAfricaMaps, et un serveur mandataire en HTTPS.

## Avec Docker

```bash
docker compose --profile app up -d --build
```

Trois services : `db`, `migrate`, qui met la base à jour puis s'arrête, et `app`, sur le port 4100. Ce port et celui de la base n'écoutent que sur la machine : `BIND_ADDRESS=0.0.0.0` l'ouvre à tout le réseau, pour un essai depuis un téléphone.

Dans un conteneur, `localhost` n'est pas votre machine. L'application appelle donc OpenAfricaMaps à `http://host.docker.internal:3005/v1`, et le navigateur garde l'adresse de `.env`. Pour un autre serveur, posez `DOCKER_OAM_URL`.

L'image de l'application pèse environ 220 Mo et tourne sans droits d'administrateur. Celle de `migrate` contient toutes les dépendances, et dépasse 1 Go : elle peut être supprimée après usage.

Sur une base neuve, le guide se remplit seul à la première visite. Créez ensuite un compte et [donnez-lui l'administration](10-authentication.md#la-première-personne-à-ladministration). Essayé le 27 décembre 2026 : 1 214 lieux de Bamako indexés, inscription, accès à l'administration. Sans proxy ni `https`.

## Sans Docker

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm db:migrate
pnpm start
```

La construction n'a besoin d'aucune variable : la même sert pour tous les environnements.

## Réglages de production

- `APP_URL` en `https://`, exactement comme dans la barre d'adresse.
- Un `BETTER_AUTH_SECRET` neuf, et un mot de passe de base différent de l'exemple.
- `OAM_API_KEY` et `OAM_PUBLIC_KEY` séparées, la seconde limitée à votre domaine.
- Pas de `DEMO_PASSWORD`, pas de `E2E`.

## Serveur mandataire

Il termine HTTPS et transmet au port 4100. Il doit réécrire `X-Forwarded-For`. Avec nginx :

```nginx
location / {
  proxy_pass http://127.0.0.1:4100;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-For $remote_addr;
}
```

## Surveiller

`/api/health` répond 200 quand la base répond. Une panne d'OpenAfricaMaps n'y paraît pas : surveillez `/v1/health` du service à part.

Le serveur écrit ses erreurs sur la sortie standard. « Index du guide non recalculé » veut dire que le service n'a pas répondu : l'ancien index reste, et le calcul reprendra à une prochaine visite.

## Sauvegarder

Les tables `user`, `account`, `place`, `contribution` et `audit_log` ne se retrouvent nulle part ailleurs.

```bash
docker compose exec db pg_dump -U oam_places -Fc oam_places > guide.dump
```

## Plusieurs instances

Rien ne l'empêche, avec deux effets : la limite des lectures et la mémoire des réponses sont propres à chaque instance, et l'index peut être recalculé deux fois.

## Mettre à jour

Sauvegardez, appliquez les migrations, puis remplacez l'application.
