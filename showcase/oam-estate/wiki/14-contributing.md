# Contribuer

## Avant de commencer

Ouvrez une issue pour un changement qui touche une règle ou plusieurs écrans. Une correction simple peut venir directement.

## Où se trouve quoi

| Je veux changer | Fichier |
| :--- | :--- |
| Une règle sur les annonces | `server/.../listings/Listings.kt` |
| Un filtre | `server/.../listings/Search.kt`, puis les deux applications |
| Un équipement | `FEATURES` dans `listings/Models.kt`, puis son nom et son icône dans `ui/Format.kt` et `Words.swift` |
| Ce qu'on demande à la carte | `server/.../maps/OamMaps.kt` |
| Une couleur | [`design/DESIGN.md`](../design/DESIGN.md) donne les trois fichiers |
| Un doute de la relecture | `console/src/lib/doubts.ts` |

## Deux applications, un seul comportement

| Android | iOS |
| :--- | :--- |
| `data/Models.kt` | `EstateKit/.../Models.swift` |
| `data/EstateApi.kt` | `EstateKit/.../EstateAPI.swift` |
| `ui/Format.kt` | `EstateKit/.../Words.swift` |
| `Graph.kt`, `data/Drawer.kt` | `EstateKit/.../Stores.swift` |
| `ui/explore/ExploreModel.kt` | `EstateKit/.../ExploreModel.swift` |
| `ui/publish/EditorModel.kt` | `EstateKit/.../EditorModel.swift` |
| `ui/parts/`, `ui/theme/` | `App/Design/` |
| Écrans de `ui/` | `App/Screens/` |

Les phrases sont les mêmes. Un changement de règle ou de texte se fait des deux côtés, dans la même demande de fusion. L'apparence peut différer là où les systèmes diffèrent.

## Écrire du code ici

- Peu de fichiers, des noms du métier, pas d'abstraction pour un seul usage.
- Un commentaire dit pourquoi, pas quoi.
- Côté serveur, un refus porte une phrase que la personne comprend.
- Aucun appel à OpenAfricaMaps hors des fichiers nommés dans [l'intégration](06-openafricamaps-integration.md#qui-appelle-quoi).
- Les avertissements de Kotlin et du lint Android sont des erreurs.

## Écrire pour les gens

Au « vous », en phrases courtes. Dire ce qui se passe, puis ce qu'on peut faire. « Pas de réseau. Réessayez dans un moment. », pas « Erreur 0 ». Une donnée inventée porte « Démo ».

## Vérifier

[Les commandes](12-testing.md#tout-lancer). Pour le Swift : `swift format lint --strict -r App EstateKit/Sources EstateKit/Tests`, depuis `ios/`.

Une version de bibliothèque se change dans `libs.versions.toml` ou `package.json`, puis le verrou se refait :

```bash
cd server  && ./gradlew dependencies --write-locks
cd android && ./gradlew :app:lock --write-locks
cd console && pnpm install
```

Des versions stables seulement.

## Un défaut du SDK

Ne corrigez rien dans `sdk/`. Notez la reproduction, l'effet, le contournement et une proposition dans [la page d'intégration](06-openafricamaps-integration.md#défauts-et-limites-du-sdk-constatés), et ouvrez une issue chez OpenAfricaMaps.
