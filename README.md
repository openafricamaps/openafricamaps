# Application mobile OpenAfricaMaps

Recherche, trajets, guidage et cartes hors ligne sur Android, iOS et le web. Elle utilise le [SDK Flutter d'OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps/tree/main/packages/flutter), que `flutter pub get` télécharge depuis GitHub.

## Lancer

Il faut Flutter 3.44 ou plus, et un [service OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps) en marche, sur le port 3005 de votre ordinateur ou à l'adresse donnée par `OAM_URL`.

```powershell
flutter pub get
flutter run -d edge
```

## Sur un téléphone Android

1. Reliez le téléphone au même Wi-Fi que l'ordinateur.
2. Copiez `build/app/outputs/flutter-apk/app-release.apk` sur le téléphone et ouvrez-le. Android demande d'autoriser l'installation.
3. Si la carte reste vide, l'adresse de l'ordinateur a changé : dans l'application, Réglages → Service de cartes, et saisissez la nouvelle (`ipconfig` l'affiche, ligne « Adresse IPv4 »), suivie de `:3005`.

Pour refaire l'APK :

```powershell
flutter build apk --release --target-platform android-arm,android-arm64 --dart-define=OAM_URL=http://192.168.1.6:3005
```

Remplacez `192.168.1.6` par l'adresse de votre ordinateur.

L'APK est signé avec la clé d'essai de l'ordinateur : il s'installe, mais ne se publie pas sur le Play Store.

## Réglages de compilation

| Réglage | Rôle |
|---|---|
| `OAM_URL` | Adresse du service au premier lancement ; elle se change ensuite dans l'application |
| `OAM_KEY` | Clé d'accès, si le service en demande une |

## Essayer le guidage sans bouger

Choisissez un lieu, « Y aller », puis « Simuler » : le véhicule roule seul, quatre fois plus vite. « Démarrer » utilise la position du téléphone.

Pour partir d'un autre endroit : appui long sur la carte (double-clic dans un navigateur), puis « Partir d'ici ».

## Travailler sur le SDK

Pour que l'application utilise votre copie du SDK au lieu de celle de GitHub, créez un fichier `pubspec_overrides.yaml` (Git l'ignore), puis relancez `flutter pub get` :

```yaml
dependency_overrides:
  openafricamaps:
    path: ../OpenAfricaMaps/packages/flutter
```

N'enregistrez pas le `pubspec.lock` obtenu ainsi : il contiendrait le chemin de votre copie.
Pour prendre la dernière version du SDK sur GitHub : `flutter pub upgrade openafricamaps`.

## Tests

```powershell
flutter test
flutter test --update-goldens test/screen_matrix_test.dart
```

La seconde commande refait les captures de `test/goldens/`. Les réponses du service sont enregistrées dans `test/fixtures/`.

## Licence

[MIT](LICENSE.md), comme le starter kit dont l'application est partie. La police Fira Sans est sous licence SIL OFL, MapLibre (`web/maplibre`) sous licence BSD ; leurs textes sont à côté des fichiers. Données de la carte : © les contributeurs d'OpenStreetMap, licence ODbL.
