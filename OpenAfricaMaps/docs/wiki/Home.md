# OpenAfricaMaps

OpenAfricaMaps est un service de cartes que vous installez sur **votre** serveur. Vous lui donnez un code pays, il télécharge les données libres d'OpenStreetMap et répond ensuite, par une API web, à ces questions :

| Question | Réponse |
| :--- | :--- |
| Où est « pharmacie Hamdallaye » ? | [Recherche et lieux](Recherche-et-lieux.md) |
| Quel est le quartier de ce point GPS, et quel repère est à côté ? | [Recherche et lieux](Recherche-et-lieux.md) |
| Comment aller de A à B en moto ? En combien de temps ? | [Itinéraires](Itineraires.md) |
| Cette adresse est-elle juste ? | [Recherche et lieux](Recherche-et-lieux.md#vérifier-une-adresse) |
| Comment partager les arrêts du matin entre plusieurs motos ? | [Itinéraires](Itineraires.md#partager-une-tournée-entre-plusieurs-livreurs) |
| Dans quelle zone est ce véhicule ? Quelle heure est-il là-bas ? | [Données](Donnees.md#zones-et-heure-locale) |
| Comment afficher la carte dans mon application, même sans réseau ? | [Cartes et hors ligne](Cartes-et-hors-ligne.md) |

L'API est rangée en quatre familles : **Maps**, **Routes**, **Places** et **Regions**. La liste est dans [API](API.md).

Ce wiki décrit le service (le « backend »), dans le dossier `OpenAfricaMaps/` du dépôt. L'administration en fait partie, à l'adresse [`/admin`](Exploitation.md#ladministration). Le site, avec l'application de cartes, est à côté, dans [`openafricamaps-site/`](https://github.com/openafricamaps/openafricamaps/blob/main/openafricamaps-site/README.md). Il est en ligne sur [openafricamaps.vercel.app](https://openafricamaps.vercel.app/fr), avec la [documentation des développeurs](https://openafricamaps.vercel.app/fr/docs). Sa carte n'y marche pas encore : elle demande un service en ligne.

> Vous découvrez le projet ? La page `docs/comprendre.html` explique les notions et les choix sans vocabulaire technique. Ouvrez-la dans un navigateur.

## Comment ça marche

```mermaid
flowchart LR
  S["Sources libres : OpenStreetMap, frontières officielles, Protomaps, Overture"] --> W["Worker : télécharge, nettoie, calcule"]
  O["Commande oam"] --> W
  W --> D[("Base PostgreSQL + PostGIS")]
  W --> F["Fichiers : carte, réseau routier, packs hors ligne"]
  D --> A["API /v1"]
  F --> A
  F --> R["OSRM : calcul des trajets"]
  R --> A
  C[("Redis : cache, facultatif")] --- A
  A --> U["Applications, SDK"]
```

Trois programmes partagent le même code :

| Programme | Rôle |
| :--- | :--- |
| **API** (`src/main.ts`) | Répond aux applications. N'importe rien. |
| **Worker** (`src/worker.ts`) | Fait les travaux longs : import d'un pays, calcul des routes, fabrication de la carte, mises à jour. |
| **Commande `oam`** (`src/cli/oam.ts`) | Sert à l'exploitant pour demander ces travaux. |

**L'idée centrale : tout peut être refait.** Les données de la base et les fichiers se reconstruisent depuis les sources. Seuls vos lieux personnalisés, vos clés d'accès et leurs statistiques sont propres à votre installation : ce sont eux qu'il faut sauvegarder. Une fois les données importées, l'API ne contacte plus aucun service extérieur.

## Les choix, et pourquoi

| Choix | Raison |
| :--- | :--- |
| **OpenStreetMap** comme source | Libre, corrigeable par tous, présente dans les 54 pays. Une correction faite dans OpenStreetMap arrive à la mise à jour suivante. |
| **Répondre au quartier, avec un repère et un Plus Code** | Beaucoup de rues n'ont ni nom ni numéro. « À 200 m de la pharmacie X, Hamdallaye » est plus utile qu'une adresse vide. |
| **Zones de quartier calculées** (Voronoï, 2,5 km au plus) | Dans OpenStreetMap, un quartier est souvent un simple point. On lui donne la zone dont il est le plus proche. |
| **Moto et voiture par défaut** ; tricycle, camion, piéton et vélo en option | Chaque mode charge un réseau routier complet en mémoire. Deux suffisent à la plupart des installations. |
| **Jamais de trajet voiture pour un piéton ou un vélo** | Les envoyer sur une voie rapide serait dangereux : l'API répond par une erreur. Pour la moto, le tricycle et le camion, le remplacement par la voiture est permis, mais signalé. |
| **Deux façons de fabriquer la carte** | Protomaps, rapide et légère, par défaut. Planetiler, plus lourde, pour ne dépendre de personne. |
| **File de travaux dans PostgreSQL** | Un service de moins à installer, et aucun travail perdu au redémarrage. |
| **Redis facultatif** | S'il tombe, l'API continue, un peu moins vite, et le reprend toute seule à son retour. |
| **Limite par clé, pas par adresse IP** | En Afrique, des milliers de téléphones partagent souvent la même adresse IP. |
| **Bascule entre versions** | Une nouvelle carte ou un nouveau réseau routier est préparé à côté, puis remplace l'ancien d'un coup. Un échec ne casse rien. |
| **Peu de dépendances** | Plus Codes, lecture des tuiles, images de carte et planification sont écrits dans le projet : moins de choses à surveiller et à mettre à jour. |

## Ce que le projet ne fait pas

- **Pas de trafic en temps réel.** Les durées peuvent s'allonger aux heures de pointe, mais ce sont des moyennes.
- **Pas de calcul d'itinéraire sans réseau.** Un pack hors ligne contient la carte et la recherche, pas les trajets.
- **Pas de modification de la carte.** Elle se fait dans OpenStreetMap.
- **Les bâtiments** sont dessinés sur la carte, mais ne se recherchent pas dans l'API.

## Les pages

| Page | Contenu |
| :--- | :--- |
| [Installation](Installation.md) | Installer, régler, mettre en production, développer |
| [Données](Donnees.md) | Sources, import d'un pays, mises à jour, base de données |
| [API](API.md) | Toutes les adresses, clés, limites et erreurs |
| [Recherche et lieux](Recherche-et-lieux.md) | Adresses, quartiers, Plus Codes, lieux, horaires |
| [Itinéraires](Itineraires.md) | Modes, navigation, matrices, tournées, trafic |
| [Cartes et hors ligne](Cartes-et-hors-ligne.md) | Fond de carte, styles, images, packs |
| [Exploitation](Exploitation.md) | Commande `oam`, administration, surveillance, pannes |
| [SDK](SDK.md) | Bibliothèques JavaScript, React Native, Flutter, Kotlin, Swift et Laravel, navigation GPS, passage depuis Google ou Mapbox |
| [Projet](Projet.md) | Code, tests, contribution, licences, glossaire |
