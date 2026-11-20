[Accueil](./README.md) › [13. SDK Officiel `@openafricamaps/sdk` & Migration](./13-sdk-officiel-et-migration.md) › **14. Swagger & Identité de Marque**

# 14. Documentation OpenAPI / Swagger & Identité de Marque

> **Résumé rapide :** OpenAfricaMaps est un dépôt **strictement backend** exposant sa documentation OpenAPI interactive sur **`/v1/docs`** ([src/bootstrap/swagger.ts](../../src/bootstrap/swagger.ts)), accompagné d'un **kit d'identité de marque complet** dans [brand/](../../brand) structuré autour des jetons W3C DTCG et de la teinte Latérite (`#C4502A`) pour vos applications mobiles et le futur projet frontend séparé.

---

## 1. Documentation OpenAPI / Swagger (`/v1/docs`)

La documentation interactive de l'API est isolée dans [src/bootstrap/swagger.ts](../../src/bootstrap/swagger.ts) et s'appuie sur `@nestjs/swagger` ([package.json](../../package.json)) avec `persistAuthorization: true` et `docExpansion: 'none'`. Elle documente :

- les contrôleurs publics `/v1/*` (paramètres `lat,lng`, énumérations de modes, en-têtes `Authorization: Bearer` / `X-API-Key`, enveloppes `{ data, meta, attribution, requestId }`, schéma `ApiKey`),
- les contrôleurs d'administration `/v1/admin/geo/*` et `/v1/admin/console/*` (protégés par `X-Admin-Token` / `Authorization: Bearer <OAM_ADMIN_TOKEN>`, schéma `bearer`).

*(Le dépôt ne contient plus d'interface web ni de playground HTML embarqué : tout portail développeur ou console d'administration est destiné à être déployé dans un projet frontend séparé consommant l'API REST et la spécification OpenAPI.)*

---

## 2. Système de Design & Kit de Marque ([brand/](../../brand))

> [!NOTE]
> Le dossier [brand/](../../brand) rassemble l'identité visuelle complète d'OpenAfricaMaps et l'ensemble de ses livrables multi-plateformes, indexés par [brand/README.md](../../brand/README.md).

### 2.1 Documents Sources & Concept Fondateur

Quatre fichiers à la racine de [brand/](../../brand) gouvernent l'ensemble des déclinaisons :

1. **[brand/BRAND.md](../../brand/BRAND.md)** : règles de marque destinées aux contributeurs et aux agents IA, fondées sur le concept **« Quartier »** : *« Un point latérite posé dans le contour d'un quartier : OpenAfricaMaps sait dire où l'on est, même là où les rues n'ont pas de nom. »*
2. **[brand/DESIGN.md](../../brand/DESIGN.md)** : fiche de direction artistique détaillant les **3 thèmes** (`Clair`, `Sombre`, `Black`), l'équilibre chromatique **`60/30/10`**, les exigences d'accessibilité **WCAG**, la typographie, les rayons de bordure et le mouvement.
3. **[brand/decisions.md](../../brand/decisions.md)** : historique des décisions graphiques validées durant la conception du kit.
4. **[brand/tokens.json](../../brand/tokens.json)** : source unique de vérité au format **W3C Design Tokens (DTCG)**, utilisée pour générer les déclinaisons CSS, Tailwind, iOS et Android.

### 2.2 Palette (3 Thèmes), Règles WCAG, Typographie & Mouvement

#### Palette multi-thèmes ([brand/DESIGN.md](../../brand/DESIGN.md) & [brand/tokens.json](../../brand/tokens.json))

| Jeton (`tokens.json`) | Variable CSS (`tokens.css`) | Clair *(défaut)* | Sombre | Black | Rôle & Part (`60/30/10`) |
|---|---|---|---|---|---|
| `color.surface` | `--color-surface` | `#FBF5F4` | `#16110F` | `#000000` | Fond de page ; découpes du logo (**60 %**) |
| `color.onSurface` | `--color-on-surface` | `#241C19` | `#EDE6E4` | `#E0DBDA` | Texte principal ; encre du logo (**30 %**) |
| `color.onSurfaceVariant` | `--color-on-surface-variant` | `#786F6C` | `#9E9795` | `#948E8D` | Texte secondaire, légendes *(dans les 30 %)* |
| `color.primary` | `--color-primary` | `#C4502A` | `#C96A4B` | `#C47358` | **Latérite** : boutons, liens, logo, marqueurs (**10 %**) |
| `color.onPrimary` | `--color-on-primary` | `#FFFFFF` | `#111111` | `#111111` | Texte et icônes posés sur `primary` |
| `color.outlineVariant` | `--color-outline-variant` | `#E3D5D1` | `#47403D` | `#332E2D` | Filets et séparateurs décoratifs *(dans les 30 %)* |

#### Règles chromatiques & contraste WCAG ([brand/BRAND.md](../../brand/BRAND.md))

- **Règle `60 / 30 / 10` (prioritaire)** : `60 %` fond ivoire (`#FBF5F4` ou `#16110F` en sombre), `30 %` encre (`#241C19`) pour le texte et les formes, `10 %` latérite (`#C4502A`) réservée aux liens, boutons, marqueurs de position et itinéraire actif. Texte courant jamais en latérite sous `18 px` sur fond clair ; erreurs en rouge-rose distinct doublé d'une icône ; aucun dégradé.
- **Combinaisons WCAG calculées** :
  - Autorisé pour tout texte (`≥ 4,5:1`) : `onSurface` sur `surface` (`15,5:1`), `onSurfaceVariant` sur `surface` (`4,5:1`).
  - Grands titres seulement (`≥ 24 px`) entre `3:1` et `4,5:1`.
  - Interdit pour du texte (`< 3:1`) : `onPrimary` sur `surface` (`1,1:1`), `outlineVariant` sur `surface` (`1,3:1`).

#### Typographie, Rayons & Mouvement

- **Titres (`font.family.titre`)** : `"Readex Pro", sans-serif` (géométrique, poids `titre-600` = `600`).
- **Corps (`font.family.corps`)** : `"Fira Sans", sans-serif` (humaniste, poids `corps-400` = `400`, `corps-600` = `600`).
- **Code** : `Fira Code` (`400`, `14px`).
- **Échelle (base `16px`, ratio `1,4`)** : Légende `12px`, Code `14px`, Corps `16px`, Sous-titre `24px`, Titre `40px`, Display `64px`.
- **Rayons (`radius.*`)** : `carte` (`10px`) et `petit` (`4px`).
- **Mouvement** : sobre et rapide — **`150 ms`** pour les états, **`250 ms`** pour les panneaux, courbe **`ease-out`**, sans rebond (*« la carte bouge, l'interface reste calme »*).

Les intégrations web prêtes à l'emploi pour votre futur projet frontend incluent [brand/web/tokens.css](../../brand/web/tokens.css) (compatible Tailwind CSS v4), [brand/web/tailwind.theme.css](../../brand/web/tailwind.theme.css) et [brand/web/tailwind.preset.js](../../brand/web/tailwind.preset.js) (preset Tailwind v3 : `presets: [require('./tailwind.preset.js')]`).

### 2.3 Construction du Logo & Variantes Vectorielles

Selon la charte ([brand/DESIGN.md](../../brand/DESIGN.md) et [brand/BRAND.md](../../brand/BRAND.md)), le symbole repose sur une **grille `8 × 8`**, avec l'unité **`X = 2,2` unités de grille** (diamètre du point latérite), une **zone de protection minimale de `1 X`** sur les quatre côtés et les **tailles minimales** suivantes : **`25 mm`** (impression, logo horizontal), **`120 px`** (écran, logo horizontal) et **`16 px`** (symbole seul). Les SVG de [brand/logos/svg/](../../brand/logos/svg) font foi et sont déclinés en **11 variantes** :

- **Empilés** (`3`) : `empile-clair`, `empile-sombre`, `empile-sombre-monochrome`
- **Horizontaux** (`5`) : `horizontal-blanc`, `horizontal-clair`, `horizontal-noir`, `horizontal-sombre`, `horizontal-sombre-monochrome`
- **Symboles seuls** (`3`) : `symbole`, `symbole-sombre`, `symbole-sombre-monochrome`

Chaque variante existe en **5 formats** sous `brand/logos/` : `svg/` (source vectorielle), `png/` (fond transparent, `1024 px` sur le plus grand côté), `webp/` (web allégé), `avif/` (compression maximale) et `pdf/` (impression vectorielle).

### 2.4 Inventaire des Livrables par Plateforme ([brand/README.md](../../brand/README.md))

| Répertoire | Cible | Contenu vérifié |
|---|---|---|
| `brand/web/` | Sites web & PWA | `favicon.svg`, `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest`, `head.html`, `tokens.css`, `tailwind.theme.css`, `tailwind.preset.js` |
| `brand/ios/` | Xcode / SwiftUI | `BrandColors.swift` + `Assets.xcassets/` (`AppIcon-1024.png` et 6 `.colorset` : `BrandSurface`, `BrandOnSurface`, `BrandOnSurfaceVariant`, `BrandPrimary`, `BrandOnPrimary`, `BrandOutlineVariant`) |
| `brand/android/` | Android (`res/`) | Icônes adaptatives + monochromes (`mipmap-anydpi-v26/` + 5 densités `mdpi` à `xxxhdpi`) et `res/values/brand_colors.xml` |
| `brand/stores/` | Boutiques mobiles | `app-store-1024.png`, `google-play-512.png`, `google-play-feature-1024x500.png` |
| `brand/social/` | Partage & GitHub | `og-image.png` (`1200×630`), `github-social-preview.png` (`1280×640`), `avatar-400.png` (`400×400`) |
| `brand/mises-en-situation/` | Supports visuels | `planche-de-marque-1.{avif,jpg,webp}` (mockups incrustés) |
| `brand/charte/` | Charte prête à diffuser | `charte-graphique.pdf` et `charte-graphique-planche.png` |

---

[← 13. SDK Officiel `@openafricamaps/sdk` & Migration](./13-sdk-officiel-et-migration.md) | [Accueil](./README.md) | [15. Déploiement Docker, Observabilité & CI/CD →](./15-deploiement-docker-observabilite-et-ci.md)
