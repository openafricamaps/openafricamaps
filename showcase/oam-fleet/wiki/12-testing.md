# Tests

| Suite | Commande | Demande |
| :--- | :--- | :--- |
| Style et analyse statique | `composer check` | rien |
| Calculs | `php artisan test --testsuite=Unit` | PostgreSQL, pour préparer la base des tests |
| Pages, droits, isolation, réception | `php artisan test --testsuite=Feature` | PostgreSQL, et `pnpm build` une fois |
| OpenAfricaMaps en vrai | `php artisan test --testsuite=Live` | PostgreSQL et un serveur OpenAfricaMaps |
| Parcours dans un navigateur | `pnpm test:e2e` | tout, et Chrome |

Les tests utilisent la base `oam_fleet_test`, créée au premier lancement. Le démarrage **refuse** toute base dont le nom ne finit pas par `_test` : un test ne peut pas vider vos données.

## Résultats du 27 décembre 2026

Sous Windows 11, PHP 8.5.0, PostgreSQL 17.5, sur une base neuve :

| Suite | Résultat |
| :--- | :--- |
| Pint, Larastan niveau 6 | aucune erreur, aucune exception ajoutée |
| Unit, Feature et Live | 75 sur 75, 1 394 vérifications |
| Unit et Feature, dans une copie neuve sans `.env` | 69 sur 69 |
| Parcours, en développement | 2 sur 2 |
| Parcours, contre l'image Docker de production | 2 sur 2 |

## Ce que les tests protègent

- **Le découpage** (`TripCutterTest`) : un véhicule garé dont le GPS tremble ne fait aucun trajet, un feu rouge n'est pas une arrivée, un silence n'invente pas de route.
- **La réception** (`IntakeTest`) : un lot envoyé deux fois, dans le désordre ou en retard donne les mêmes trajets que dans l'ordre.
- **Les alertes** (`WatchesTest`, `IntakeTest`) : garé au bord d'une zone, aucune alerte ; un excès sur deux lots, une seule.
- **L'isolation** (`IsolationTest`) : chaque page et chaque action, avec les identifiants d'une autre organisation. La base, attaquée directement, refuse aussi.
- **Les droits** (`PermissionsTest`) : chaque action, avec les quatre rôles.
- **Les pannes** (`LateTripsTest`, `ZonesTest`) : OpenAfricaMaps ne répond pas, avec `Oam::fake()`.

Une action nouvelle sans ligne dans `IsolationTest` et `PermissionsTest` n'est pas protégée.

## Les deux parcours

`e2e/fleet.spec.js` ouvre un vrai navigateur, et joue lui-même le boîtier GPS avec des requêtes HTTP.

1. Une entreprise s'inscrit, ajoute un véhicule et un boîtier, dessine une zone. Le véhicule roule sur une vraie route : sa vitesse change à l'écran **sans recharger**, l'alerte d'entrée arrive, le trajet se termine, reçoit ses lieux et son tracé, et se rejoue. Une seconde entreprise, connectée en même temps, ne voit rien passer.
2. Un script déguisé en photo est refusé, une vraie image acceptée. Une personne invitée en lecture seule regarde et ne peut rien changer, même en tapant l'adresse.

Un message d'erreur de Livewire, d'Alpine ou de la politique de contenu fait échouer le parcours. **Aucun son** : le navigateur est lancé muet.

Playwright lance ce qui manque et reprend ce qui tourne déjà. Contre un déploiement :

```bash
E2E_URL=http://localhost:4400 pnpm test:e2e
```

Juste après `migrate --seed`, videz d'abord la file avec `php artisan queue:work --stop-when-empty` : le trajet du test attendrait derrière ceux de la démonstration, et le parcours échouerait.

Arrêtez `fleet:simulate` avant : sur un serveur qui répond à une demande à la fois, il ralentit le test.

## Mesures

| Mesure | Valeur | Où |
| :--- | :--- | :--- |
| Lire la journée d'un véhicule | 2 ms | sur 2 009 400 positions |
| Recevoir une position | 77 ms, médiane de 20 | image Docker, Docker Desktop |
| Recevoir cinq cents positions | 293 ms, médiane de 5 | idem |
| Mémoire des cinq conteneurs | environ 410 Mo | au repos, base comprise |

Ces temps comptent l'écriture, les zones, les alertes et l'envoi en direct, demandés l'un après l'autre. Aucune mesure n'a été faite avec beaucoup de boîtiers en même temps.

## Ce qu'aucun test ne couvre

- Un vrai boîtier GPS, et un vrai véhicule.
- Une flotte de plusieurs centaines de véhicules en direct.
- L'envoi d'un e-mail par un vrai serveur.
- L'intégration continue : le fichier existe, il n'a jamais tourné sur GitHub.
