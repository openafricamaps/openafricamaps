# Application d'essai du SDK Flutter OpenAfricaMaps

Faite sur une copie du starter kit Flutter. Elle sert à essayer `packages/flutter` d'OpenAfricaMaps, qui doit se trouver dans le dossier voisin `../OpenAfricaMaps`.

## Lancer

Le service de cartes doit tourner (port 3005).

```powershell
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

L'APK est signé avec la clé d'essai de l'ordinateur : il s'installe, mais ne se publie pas sur le Play Store.

## Réglages de compilation

| Réglage | Rôle |
|---|---|
| `OAM_URL` | Adresse du service au premier lancement ; elle se change ensuite dans l'application |
| `OAM_KEY` | Clé d'accès, si le service en demande une |

## Essayer le guidage sans bouger

Choisissez un lieu, « Y aller », puis « Simuler » : le véhicule roule seul, quatre fois plus vite. « Démarrer » utilise la position du téléphone.

Pour partir d'un autre endroit : appui long sur la carte (double-clic dans un navigateur), puis « Partir d'ici ».

## Tests

```powershell
flutter test
flutter test --update-goldens test/screen_matrix_test.dart
```

La seconde commande refait les captures de `test/goldens/`. Les réponses du service sont enregistrées dans `test/fixtures/`.
