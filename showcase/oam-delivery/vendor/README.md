# SDK officiels d'OpenAfricaMaps

Copiés ici sans modification, en attendant de pouvoir les installer depuis pub.dev et npm.

| Paquet | Version | Où il sert | Origine |
| :--- | :--- | :--- | :--- |
| `openafricamaps/` | 1.0.0 | `mobile/`, en dépendance `path` | `sdks/flutter` du dépôt OpenAfricaMaps, commit `da2b0af`, sans `build/` ni `.dart_tool/` |
| `openafricamaps-sdk-1.0.0.tgz` | 1.0.0 | `api/` et `console/` | paquet npm `@openafricamaps/sdk`, le même que dans OAM-Places et OAM-Ride |

SHA-256 de l'archive : `95671586b8ace01cec6f224852b1b163eaea0aff61d86580d43ecd48c613921d`.

**Ne modifiez rien ici.** Un défaut se signale à OpenAfricaMaps, et son contournement se note dans [la page d'intégration](../wiki/06-openafricamaps-integration.md).

## Passer aux paquets publiés

Quand le SDK Flutter sera sur pub.dev, remplacez dans `mobile/pubspec.yaml` :

```yaml
openafricamaps: ^1.0.0        # au lieu de path: ../vendor/openafricamaps
```

et dans `api/package.json` et `console/package.json`, `"@openafricamaps/sdk": "^1.0.0"` au lieu de l'archive.
