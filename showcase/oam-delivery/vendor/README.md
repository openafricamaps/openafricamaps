# SDK officiels d'OpenAfricaMaps

Copiés ici sans modification quand l'application a été construite, avant leur publication.

| Paquet | Version | Où il sert | Origine |
| :--- | :--- | :--- | :--- |
| `openafricamaps/` | 1.0.0 | `mobile/`, en dépendance `path` | `sdks/flutter` du dépôt OpenAfricaMaps, commit `8e551f8`, sans `build/` ni `.dart_tool/` |
| `openafricamaps-sdk-1.0.0.tgz` | 1.0.0 | `api/` et `console/` | paquet npm `@openafricamaps/sdk`, le même que dans OAM-Places et OAM-Ride |

SHA-256 de l'archive : `94822c16f8e020f7ce2b6a2cfd3487485b4bcb26f56cbd912121b4dbc6bc10cf`.

**Ne modifiez rien ici.** Un défaut se signale à OpenAfricaMaps, et son contournement se note dans [la page d'intégration](../wiki/06-openafricamaps-integration.md).

## Passer aux paquets publiés

Le SDK JavaScript est [sur npm](https://www.npmjs.com/package/@openafricamaps/sdk) et le SDK Flutter [sur pub.dev](https://pub.dev/packages/openafricamaps). Pour les prendre là, remplacez dans `mobile/pubspec.yaml` :

```yaml
openafricamaps: ^1.0.0        # au lieu de path: ../vendor/openafricamaps
```

et dans `api/package.json` et `console/package.json`, `"@openafricamaps/sdk": "^1.0.0"` au lieu de l'archive.
