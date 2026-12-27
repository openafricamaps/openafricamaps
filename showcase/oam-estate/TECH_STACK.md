# Technologies

Des versions stables seulement, figées par un fichier de verrouillage dans chaque partie. Relevées le 27 décembre 2026.

## Serveur

| Rôle | Choix | Version | Pourquoi |
| :--- | :--- | :--- | :--- |
| Langage | Kotlin, JVM 21 | 2.4.21 | Le même que l'application Android, et le SDK Kotlin d'OpenAfricaMaps y marche sans adaptation |
| Serveur HTTP | Ktor, moteur Netty | 3.6.3 | Léger, en coroutines, sans magie |
| Base | PostgreSQL et PostGIS | 17 et 3.5 | Chercher dans un quartier ou un temps de trajet est une question de géométrie |
| Accès à la base | JDBC, HikariCP | 42.7.15, 7.1.0 | Le SQL de PostGIS s'écrit tel quel : un ORM le cacherait mal |
| Migrations | Flyway | 13.15.0 | Au démarrage, dans l'ordre |
| Cartes | `openafricamaps` pour Kotlin | 1.0.0 | SDK officiel |
| Tests | kotlin.test, JUnit 5, Ktor test host | | Sur une vraie base |

## Android

| Rôle | Choix | Version |
| :--- | :--- | :--- |
| Interface | Jetpack Compose, Material 3 | BOM 2026.06.01 |
| Navigation | Navigation Compose | 2.9.4 |
| Réseau | OkHttp, kotlinx.serialization | 5.3.2, 1.12.0 |
| Images | Coil | 3.4.0 |
| Cartes | `openafricamaps-android`, sur MapLibre Native | 1.0.0 |
| Construction | Android Gradle Plugin, Gradle | 9.5.3, 9.9.4 |
| Tests | Robolectric, Compose UI Test, MockWebServer | 4.18.1, BOM, 5.3.2 |

Android 6 (API 23) au moins, cible API 36. Un APK par processeur : environ 14 Mo.

## iOS

| Rôle | Choix | Version |
| :--- | :--- | :--- |
| Langage | Swift, vérification complète de la concurrence | 6.2 au moins |
| Interface | SwiftUI, Observation | iOS 17 au moins |
| Cartes | `OpenAfricaMaps` et `OpenAfricaMapsUI`, sur MapLibre Native | 1.0.0 |
| Projet | XcodeGen : le projet Xcode n'est pas versionné | |
| Tests | Swift Testing, sous Linux et macOS | |

Aucune autre dépendance : le réseau, les images et le trousseau sont ceux du système.

## Console

| Rôle | Choix | Version |
| :--- | :--- | :--- |
| Cadre | Next.js, App Router | 16.5.3 |
| Interface | React, Tailwind CSS, Radix UI | 19.3.0, 4.3.5, 1.10.0 |
| Cartes | `@openafricamaps/sdk` | 1.0.0 |
| Langage | TypeScript | 6.0 |
| Tests | `node --test`, Playwright | 24, 1.66.1 |

## Fichiers de verrouillage

| Partie | Fichier |
| :--- | :--- |
| Serveur | `server/gradle.lockfile`, toutes les configurations |
| Android | `android/app/gradle.lockfile`, ce qui entre dans l'application et dans ses tests |
| iOS | `ios/EstateKit/Package.resolved` |
| Console | `console/pnpm-lock.yaml` |
