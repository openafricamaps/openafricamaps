# Tests

## Tout lancer

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Ces trois commandes n'ont besoin ni de base, ni de réseau, ni de serveur de cartes. `pnpm lint` et `pnpm test` comprennent l'application (`flutter analyze`, `flutter test`).

L'intégration demande la base (`pnpm db:up`) et OpenAfricaMaps :

```bash
pnpm -C api test:integration
```

Les parcours utilisent les versions construites :

```bash
pnpm db:setup
pnpm -C api build
pnpm -C console build
pnpm mobile:web          # compile, puis sert ; laissez-le tourner
pnpm test:e2e            # dans un autre terminal
```

Playwright lance les serveurs qui manquent et se sert de ceux qui tournent. **Arrêtez `pnpm simulate` avant** : ses livreurs prendraient les courses.

## Ce qui est couvert

| Suite | Outil | Contenu |
| :--- | :--- | :--- |
| API, unitaires | Vitest | Frais, états d'une commande, horaires, ordre d'une tournée, mémoire des adresses |
| API, intégration | Vitest, PostGIS, OpenAfricaMaps | Droits de chaque rôle, prix, commande complète, deux livreurs en même temps, code de remise, tournée, positions, temps réel, photos, limites de débit |
| Application | `flutter test` | Calculs, reprise après coupure, file d'attente, guidage, écrans à 320 px avec un texte agrandi, contrastes des trois thèmes |
| Un repas, du panier à la porte | Playwright | Cliente, livreur, commerçante et équipe dans quatre fenêtres |
| Trois colis, une seule tournée | Playwright | Six arrêts rangés par le serveur, menés jusqu'au bout |

Le 27 décembre 2026, depuis une copie neuve et un volume neuf, en suivant le README : 31 tests d'API, 43 d'intégration, 48 d'application et les deux parcours passent, avec les types et le lint.

L'intégration se sert de bases à elle, `oam_delivery_test_1` et suivantes, créées toutes seules sur le même serveur. Vos données ne sont pas touchées.

### Le premier parcours

1. La cliente pose un point sur la carte, ajoute une consigne et deux plats. Le prix affiché est celui de la base.
2. Le bon arrive au comptoir sans recharger. La commerçante accepte.
3. Le livreur reçoit la proposition, la prend, roule jusqu'au commerce. Les phrases dites sont vérifiées.
4. Il prend la commande, roule jusqu'à la cliente, qui voit sa position changer.
5. Un faux code est refusé, le bon ferme la commande. Le livreur n'a jamais reçu ce code.
6. Chacun retrouve la commande chez lui.

Le trajet est joué par `RouteDrive` sur la vraie route : un ordinateur ne roule pas. L'écran affiche alors « Simulation ».

## Aucun son

Le guidage parle. Sous Windows, la voix d'un navigateur sort par le système : `--mute-audio` ne la coupe pas. [`e2e/silence.ts`](../e2e/silence.ts) remplace donc `speechSynthesis` avant la première ligne de chaque page. Les phrases sont gardées, et le parcours les vérifie.

**Importez toujours `test` depuis `e2e/world.ts`**, jamais depuis `@playwright/test` : c'est lui qui rend muette chaque fenêtre, même celles ouvertes à la main. Dans `flutter test`, le canal de la voix est un faux.

L'application, elle, garde sa voix et son bouton pour la couper.

## Piloter Flutter dans un navigateur

Flutter dessine dans un canevas : il n'y a pas de boutons dans la page. Les tests activent l'arbre des lecteurs d'écran, puis cherchent un identifiant :

```dart
Named(id: 'order-send', button: true, child: …)      // dans l'application
```

```ts
await phone.tap('order-send');                       // dans le parcours
```

Un écran que le test sait lire est donc aussi un écran qu'un lecteur d'écran sait lire. Un champ de saisie n'existe dans la page qu'une fois touché : `phone.write()` s'en charge.

## La construction Android

Faite le 27 décembre 2026 sous Windows 11, dans le dossier du projet :

```bash
cd mobile && flutter build apk --debug --target-platform android-arm64
```

```text
√ Built build\app\outputs\flutter-apk\app-debug.apk   (6 min 07 s, 127 Mo)
```

`aapt2` y lit `minSdkVersion 24`, `targetSdkVersion 36`, et les autorisations du manifeste, sans autre demande sensible. MapLibre, SQLite et le moteur de Flutter y sont pour `arm64-v8a`. Outils : Gradle 9.3.1, Android Gradle Plugin 9.1.0, Kotlin 2.4.0, NDK 28.2.13676358, build-tools 36.0.0. C'est une version de développement, signée avec la clé d'essai. **La version publiée n'a pas été construite.**

Flutter prévient que `flutter_tts` applique encore l'ancien greffon Kotlin : une version future de Flutter demandera sa mise à jour.

## Ce qu'aucun test ne couvre

**Sur un téléphone, seule la liste des commerces a été vue**, sur un Galaxy A16 sous Android 17. La version Android a été compilée, la version iOS non. À vérifier en premier sur un appareil :

1. la carte native, en clair et en sombre, avec les cuvettes à la bonne taille ;
2. le refus de la localisation, qui doit mener au point posé à la main ;
3. le suivi écran éteint, avec la notification permanente d'Android, et son autorisation depuis Android 13 ;
4. une tournée entière avec une vraie coupure du réseau ;
5. la voix en français, et le stockage chiffré après un redémarrage.
