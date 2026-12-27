# Technologies et versions

Versions installées, lues dans `composer.lock` et `pnpm-lock.yaml` le 27 décembre 2026. Le raisonnement général est dans [le wiki](wiki/05-technologies.md).

## Serveur

| Outil | Version | Pourquoi |
| :--- | :--- | :--- |
| PHP | 8.3 ou plus, essayé avec 8.5.0 | `readonly`, énumérations, types stricts partout |
| Laravel | 13.49.0 | File, tâches planifiées, sessions, validation, diffusion |
| Livewire | 4.4.13 | Les pages, sans écrire une API pour soi-même |
| Flux | 2.22.0, composants gratuits | Champs, menus et fenêtres accessibles. **Licence propre, pas un logiciel libre** |
| Reverb | 1.15.0 | Temps réel, sans service extérieur |
| `openafricamaps/laravel` | 1.0.0 | Carte, trajets, lieux, zones de trajet, distances |
| PostgreSQL | 17 (17.5 dans l'image) | Tables partitionnées par mois |
| PostGIS | 3.5.2 | Distance au bord d'une zone, contours |

Redis n'est pas nécessaire : file, cache et sessions sont dans PostgreSQL. L'image Docker contient l'extension pour qui veut l'activer.

## Navigateur

| Paquet | Version | Pourquoi |
| :--- | :--- | :--- |
| Alpine | fourni par Livewire | La carte vivante, le rejeu, le dessin des zones |
| MapLibre GL JS | fourni par le SDK | Le moteur de carte de `<x-oam-map>` |
| Tailwind CSS | 4.3.5 | Un seul fichier de couleurs, lu aussi par la carte |
| Vite | 8.4.6 | Construction |
| `laravel-echo`, `pusher-js` | 2.6.5, 8.6.0 | Écouter Reverb |
| Spline Sans, Spline Sans Mono | paquets 6.0.0 | Les mots et les relevés |

## Vérification

| Outil | Version |
| :--- | :--- |
| PHPUnit | 12.5.51 |
| Larastan | 3.16.0, niveau 6 |
| Pint | 1.33.0 |
| Playwright | 1.66.1 |

## Production

Une image Docker, FrankenPHP 1.14 avec PHP 8.5, pour cinq rôles : migrations, site, file, direct, tâches planifiées.
