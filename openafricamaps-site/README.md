# openafricamaps-site

Le site d'OpenAfricaMaps, en Next.js :

- `/` : la page de présentation, avec le zoom en 3D du continent jusqu'à une rue de Bamako, et le nom en relief en bas de page ;
- `/brand` : la marque, avec les logos à télécharger, les couleurs et les polices ;
- `/docs` : la documentation des développeurs ;
- `/carte` : l'application de cartes (recherche, trajets, tournées, zones, hors ligne). L'administration est dans le service, à son adresse `/admin`.

Tout est en anglais par défaut, et en français sous `/fr`, `/fr/brand`, `/fr/docs` et `/fr/carte`. Changer de langue garde la même page ; dans la carte, le choix est dans les réglages.

## Démarrer

Il faut Node 22 ou plus, pnpm, et le service OpenAfricaMaps en marche.

```powershell
# 1. Dans le dossier OpenAfricaMaps, avec PORT=3005 dans son .env
pnpm start:dev
```

```powershell
# 2. Dans ce dossier
pnpm install
pnpm dev
```

Ouvrez <http://localhost:5190>. La page de présentation s'affiche même sans le service ; la carte, non.

Le service est cherché sur `http://localhost:3005`. Pour une autre adresse, copiez `.env.example` en `.env`.
Ces valeurs sont lues à la construction : relancez `pnpm build` après un changement.

Un service installé avec Docker écoute sur le port 3000, sauf avec `API_PORT=3005` dans son `.env`. Il demande aussi une clé : saisissez-la dans la carte, page Réglages.

Pour la carte sans connexion, le service doit d'abord en préparer une. Dans le dossier `OpenAfricaMaps` :

```powershell
node dist/cli/oam.js offline-pack bamako --bbox -8.12,12.53,-7.87,12.73 --name Bamako
```

## En ligne

Le site est sur Vercel, à <https://openafricamaps.vercel.app>. Chaque changement de `main` le remet à jour. Dans les réglages du projet Vercel, *Root Directory* est `openafricamaps-site`.

- **La carte et les liens d'essai de la documentation** n'y marchent pas encore : il faut un service en ligne, puis son adresse dans la variable `OAM_URL`, et un nouveau déploiement. Les pages ne peuvent charger des données que du site et de cette adresse : voir `contentPolicy` dans `next.config.ts`.
- **Le formulaire d'avis** demande la variable `AVIS_GITHUB_TOKEN` : voir [Lire les avis](#lire-les-avis). Sans elle, il répond que l'avis n'est pas parti.

## Où se trouve quoi

| Dossier | Contenu |
| --- | --- |
| `src/app/(accueil)`, `(accueil-fr)` | Les pages `/` et `/brand`, dans chaque langue |
| `src/app/(docs)`, `(docs-fr)` | La documentation, dans chaque langue |
| `src/app/(carte)`, `src/app/(carte-fr)` | Les pages de la carte : une par écran (`/carte/trajet`, `/fr/carte/trajet`…), avec son titre. La carte est dans leur `layout.tsx` : elle reste en place d'un écran à l'autre |
| `src/langue.ts` | Les langues, et l'adresse d'une page dans chacune |
| `src/accueil` | Les sections de la présentation et leurs animations |
| `src/accueil/texts.ts` | Tous les textes de la présentation, en anglais et en français |
| `src/marque` | La page de la marque et ses textes ; ses logos, dans `public/marque`, viennent du dépôt [brand](https://github.com/openafricamaps/brand) |
| `src/docs` | La documentation : `apis.ts` (anglais), `apis.fr.ts` (traduction), `guides/en`, `guides/fr`, la recherche, les consignes pour les agents (`agents.ts`), le thème clair ou sombre (`theme.ts`, couleurs dans `docs.css`) |
| `src/components/keyframery` | Composants animés Keyframery, copiés tels quels : ne pas les modifier |
| `src/accueil/facts.ts` | Tous les chiffres affichés, avec leur source |
| `src/accueil/scene` | Les scènes 3D (three.js) : `scene.ts` en haut, `name.ts` en bas |
| `src/carte/pages.ts` | La liste des écrans de la carte, leurs adresses et leurs noms. Un nouvel écran s'ajoute ici et dans les deux dossiers `src/app` |
| `src/carte` | L'application de cartes ; chaque texte s'écrit `tr('anglais', 'français')` (`src/carte/lib/i18n.ts`) |
| `public/donnees` | Les formes de l'Afrique et les rues de Bamako, pour la 3D |
| `src/avis.ts`, `src/app/avis` | Recevoir et garder les avis des visiteurs |
| `scripts` | Refaire ces données (`afrique.mjs`, `bamako.py`, `nom.py` pour les lettres du nom), les réponses de la page (`puissance.mjs`) et de la documentation (`docs.mjs`) et les captures d'écran (`ecrans.mjs`) |
| `vendor` | Le SDK for JavaScript 1.0.0, copié avant sa première publication. Il est maintenant sur [npm](https://www.npmjs.com/package/@openafricamaps/sdk) |

Les choix de couleurs, de polices et de mouvement sont dans [design.md](design.md).

## Changer un texte

- Présentation : `src/accueil/texts.ts`, dans les deux langues.
- Documentation : la phrase anglaise dans `src/docs/apis.ts`, puis sa traduction dans `src/docs/apis.fr.ts`. `pnpm test` signale une phrase sans traduction.
- Guides : un fichier par langue, dans `src/docs/guides`.

Pour les agents, chaque page existe en Markdown (`/docs/places.md`) et `/llms.txt` donne la liste (`/fr/llms.txt` en français).

## Lire les avis

Les avis peuvent contenir des e-mails et des téléphones : ils ne doivent jamais être publics.

**Sur Vercel**, qui ne garde pas les fichiers, chaque avis devient une fiche (*issue*) du dépôt **privé** [openafricamaps/avis](https://github.com/openafricamaps/avis/issues), et GitHub prévient par e-mail. Pour le mettre en marche :

1. Sur GitHub, *Settings*, *Developer settings*, *Fine-grained tokens* : créez un jeton pour l'organisation `openafricamaps`, limité au dépôt `avis`, avec la seule permission *Issues : Read and write*.
2. Sur Vercel, *Settings*, *Environment Variables* : ajoutez-le sous le nom `AVIS_GITHUB_TOKEN`, puis redéployez.

Le jeton a une date de fin : refaites-le avant. `AVIS_GITHUB_REPO` change le dépôt, qui doit rester privé.

**Sur votre serveur**, sans jeton, chaque avis est une ligne de `avis/avis.jsonl`. `AVIS_FILE` change ce fichier, qui n'est jamais envoyé dans Git.

```powershell
Get-Content avis/avis.jsonl -Encoding utf8 | ConvertFrom-Json | Format-List
```

## Vérifier

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

Les essais `test:e2e` ouvrent Edge et demandent le service. `E2E_SITE` donne l'adresse d'un autre site à essayer.
Celui de l'application installée demande la version construite (`pnpm build` puis `pnpm start`) et une carte hors ligne préparée.

## Données

- Rues, bâtiments, lieux et trajets : © les contributeurs d'OpenStreetMap, licence ODbL. Les hauteurs des bâtiments de la scène 3D sont inventées.
- Contours des pays : Natural Earth, domaine public.

## Licences

Le code est sous [licence Apache 2.0](LICENSE). Les composants Keyframery gardent leur licence MIT, les données et les logos la leur : le détail est dans [NOTICE](NOTICE).
GSAP, qui fait les animations de la présentation, s'utilise gratuitement mais n'est pas un logiciel libre.
