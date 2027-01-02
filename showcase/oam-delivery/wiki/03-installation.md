# Installation

## Il vous faut

| Outil | Version | Pour |
| :--- | :--- | :--- |
| Node.js | 24 | L'API, la console, les scripts |
| pnpm | 11 | Les paquets |
| Flutter | 3.47 ou plus | L'application |
| Docker | 27 ou plus | La base |
| Google Chrome | récent | Les parcours de test |
| OpenAfricaMaps | `/v1` joignable | Les cartes et les trajets |

Le serveur OpenAfricaMaps doit avoir les données du Mali et un moteur d'itinéraires. Sans lui, l'application s'ouvre, mais aucun prix ne peut être calculé. Vérifiez-le ainsi :

```bash
curl "http://localhost:3005/v1/routes/eta?from=12.6596,-7.9851&to=12.6535,-7.9835&mode=motorcycle"
```

Si le serveur répond `401`, il demande une clé : ajoutez `-H "Authorization: Bearer <clé secrète>"`, et mettez cette clé dans `OAM_API_KEY`.

## Installer

Depuis `oam-delivery/` :

```bash
pnpm run setup
```

La commande installe les paquets de chaque partie, copie le moteur de carte dans l'application web, puis lance `flutter pub get`.

```bash
cp api/.env.example api/.env
cp console/.env.example console/.env
```

Donnez une valeur à `JWT_SECRET` dans `api/.env` :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## La base

```bash
pnpm db:up      # PostgreSQL et PostGIS, sur 127.0.0.1:5543
pnpm db:setup   # les tables, puis les données de démonstration
```

`db:setup` demande à OpenAfricaMaps la zone de chaque commerce et de vrais trajets pour l'historique : le serveur de cartes doit donc répondre. La commande peut être relancée : elle remet les données de démonstration à neuf et ne touche pas aux vrais comptes.

## Lancer

Chaque partie dans son terminal :

```bash
pnpm -C api dev        # http://localhost:4300
pnpm -C console dev    # http://localhost:4301
pnpm mobile:web        # http://localhost:4302, compile puis sert l'application
```

La première compilation web prend quelques minutes. Pour resservir la dernière sans recompiler : `node scripts/serve-web.mjs --no-build`.

## Les comptes de démonstration

Leur mot de passe est `SEED_PASSWORD`, dans `api/.env.example`.

| Compte | Numéro | Où |
| :--- | :--- | :--- |
| Équipe | `20 00 00 01` | Console |
| Cliente | `20 00 00 02` | Application |
| Livreur | `20 00 00 03` | Application |
| Commerçante, La Cuvette d'Oumou | `20 00 00 04` | Console |

## Essayer

1. Ouvrez l'application dans deux fenêtres privées, l'une pour la cliente, l'autre pour le livreur, et la console pour la commerçante.
2. Livreur : **Tournée**, puis l'interrupteur « en service ». Le navigateur demande la position. Hors de Bamako, aucune course n'apparaît : simulez une position dans les outils de développement de Chrome (`More tools`, `Sensors`), par exemple `12.6592, -7.9898`.
3. Cliente : choisissez une adresse, un commerce, commandez.
4. Commerçante : **Accepter**, puis **C'est prêt**.
5. Livreur : acceptez, touchez **Y aller**, puis **Simuler** ou **Rouler** : la moto roule sur la vraie route, et l'écran écrit « Simulation ».
6. À la porte, tapez le code que la cliente voit sur son écran.

Pour une ville qui bouge seule : `pnpm simulate` met en ligne des livreurs simulés, toujours nommés comme tels.

## Sur un téléphone

```bash
cd mobile
flutter run --dart-define=API_URL=http://192.168.1.20:4300 --dart-define=OAM_URL=http://192.168.1.20:3005/v1
```

- Remplacez l'adresse par celle de votre ordinateur sur le même Wi-Fi. Un émulateur Android trouve seul la machine (`10.0.2.2`).
- Les versions de développement acceptent `http`. Une version publiée demande `https`.
- iOS demande un Mac avec Xcode. Rien n'y a été compilé ici.

L'APK de développement, sans téléphone branché :

```bash
cd mobile && flutter build apk --debug
```

## Tout dans Docker

`docker compose --profile app up -d --build` construit l'API et la console et les lance avec la base. Voir [le déploiement](13-deployment.md).
