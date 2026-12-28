# Technologies

Les versions exactes sont dans [`TECH_STACK.md`](../TECH_STACK.md). Cette page dit pourquoi.

## Laravel et Livewire

Un outil d'entreprise a beaucoup de formulaires, de listes et de droits. Livewire les écrit en PHP, avec la validation et les droits au même endroit que les données, sans seconde application ni API pour soi-même. La seule API du projet est celle des boîtiers.

La carte vivante, elle, ne passe pas par Livewire : elle est dans une partie `wire:ignore`, tenue par Alpine. Une position reçue déplace un véhicule sans redessiner la page.

## Flux

[Flux](https://fluxui.dev) est la bibliothèque d'interface de l'équipe de Livewire. Toute l'interface en vient, sauf la carte : tables, cartes, listes, champs, états. Seuls ses composants gratuits sont utilisés. Champs, menus, fenêtres et messages y sont accessibles au clavier et aux lecteurs d'écran.

**Sa licence n'est pas libre.** Le code d'OAM-Fleet est sous Apache-2.0, Flux garde ses propres conditions. Le dépôt n'en contient rien, Composer l'installe. Pour une version entièrement libre, il faudrait remplacer les balises `<flux:…>` par des composants Blade : le reste du code n'en dépend pas.

Les graphiques, les onglets et les curseurs de Flux sont payants. Les statistiques montrent donc une table, avec une barre `flux:progress` par jour. La règle et les remplacements sont dans [`design/DESIGN.md`](../design/DESIGN.md).

## Reverb

Le serveur WebSocket de Laravel tourne à côté de l'application, sans service extérieur ni abonnement. Une flotte ne confie pas les déplacements de ses chauffeurs à un tiers.

## PostgreSQL et PostGIS

Une flotte de cent véhicules écrit environ dix millions de positions par mois. La table est **partitionnée par mois** : effacer un vieux mois retire une partition, sans parcourir la table. PostGIS calcule la distance au bord d'une zone, ce qui demande un vrai calcul sur la Terre.

**Mesure** : 2 009 400 positions, cent véhicules, 380 Mo avec les index. Lire la journée d'un véhicule, 1 005 positions, prend 2 ms une fois les pages en mémoire.

## Ce qui a été écarté

| Écarté | Raison |
| :--- | :--- |
| Redis obligatoire | PostgreSQL suffit à une flotte de cette taille. Un service de moins à surveiller |
| TimescaleDB | Les partitions de PostgreSQL suffisent, et tous les hébergeurs les ont |
| Une application de page unique | Deux applications à tenir, pour un écran sur quinze qui bouge |
| `Oam::geofence()` pour les alertes | Il ne donne pas la distance au bord, et demande le réseau. Voir [l'intégration](06-openafricamaps-integration.md) |
