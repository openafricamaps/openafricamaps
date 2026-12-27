# 3. Installation

## Ce qu'il faut

- Node.js 22.12 ou plus
- pnpm 11 (`corepack enable` suffit avec Node.js 24)
- Docker, pour la base
- Un serveur OpenAfricaMaps avec les données de la ville

Vérifiez que le serveur répond :

```bash
curl http://localhost:3005/v1/health
```

## Étapes

**1. Les dépendances.** Le SDK vient de `vendor/`, le reste du registre npm.

```bash
pnpm install
```

**2. La configuration.**

```bash
cp .env.example .env
openssl rand -base64 32
```

Mettez la valeur obtenue dans `BETTER_AUTH_SECRET`. Le reste convient à une installation locale ; [la page 4](04-configuration.md) décrit chaque variable.

**3. La base.** Elle écoute sur le port 5541, sur votre machine seulement.

```bash
pnpm db:up
pnpm db:migrate
```

**4. Les données de démonstration.**

```bash
pnpm db:seed
```

Le script lit tous les lieux de la ville dans OpenAfricaMaps pour écrire l'index du guide, puis crée quatre comptes et treize contributions. Pour une vraie installation, sautez cette étape : l'index se calcule seul après la première visite. Il faudra alors [nommer une première personne à l'administration](10-authentication.md#la-première-personne-à-ladministration).

**5. Lancer.**

```bash
pnpm build
pnpm start
```

L'application est sur `http://localhost:4100`. Pour développer, `pnpm dev`.

## Repartir de zéro

```bash
docker compose down -v
```

Cette commande supprime la base et tout son contenu.

## Enlever la démonstration

```bash
pnpm db:seed --remove
```

Seules les lignes marquées `is_demo` partent.
