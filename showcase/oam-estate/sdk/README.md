# Les SDK d'OpenAfricaMaps

Aucun SDK n'est encore publié sur Maven Central, npm ou un dépôt SwiftPM. Ce dossier contient donc les paquets officiels, version 1.0.0, **sans modification** :

| Dossier | Paquet | Utilisé par |
| :--- | :--- | :--- |
| `maven/` | `io.github.openafricamaps:openafricamaps` et `openafricamaps-android` | `server/`, `android/` |
| `swift/` | `OpenAfricaMaps` et `OpenAfricaMapsUI` | `ios/` |
| `openafricamaps-sdk-1.0.0.tgz` | `@openafricamaps/sdk` | `console/` |

Quand ils seront publiés, supprimez ce dossier et retirez :

- les blocs `maven { url = uri("../sdk/maven") }` des deux `settings.gradle.kts` ;
- le chemin de `ios/project.yml` et de `ios/EstateKit/Package.swift`, à remplacer par l'adresse du dépôt ;
- le `file:` de `console/package.json`.

Un défaut se signale à OpenAfricaMaps. Il ne se corrige pas ici : voir [l'intégration](../wiki/06-openafricamaps-integration.md#défauts-et-limites-du-sdk-constatés).
