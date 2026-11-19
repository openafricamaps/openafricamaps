[Accueil](./README.md) › [13. SDK Officiel `@openafricamaps/sdk` & Migration](./13-sdk-officiel-et-migration.md) › **14. Playground, Swagger & Identité de Marque**

# 14. Playground, Swagger & Identité de Marque

> **Résumé rapide :** OpenAfricaMaps embarque deux surfaces développeur prêtes à l'emploi — un **API Playground interactif** couplé à MapLibre GL (`/playground`, [assets/playground/index.html](../../assets/playground/index.html)) et une **documentation OpenAPI / Swagger** (`/v1/docs`, [src/bootstrap/swagger.ts](../../src/bootstrap/swagger.ts)) — ainsi qu'un **kit d'identité de marque complet** dans [brand/](../../brand) structuré autour des jetons W3C DTCG et de la teinte Latérite (`#C4502A`).

---

## 1. API Playground Interactif (`/playground`)

Le Playground est une application monopage autonome (HTML/CSS/JS vanille sans build frontend requis) servie directement par l'API HTTP depuis [assets/playground/index.html](../../assets/playground/index.html).

### 1.1 Authentification, Carte & Fonctions Ergonomiques

- **Contrôle d'activation** : peut être désactivé en production via `OAM_PLAYGROUND_ENABLED=false` (recommandé dans [SECURITY.md](../../SECURITY.md#L16)).
- **Clé API mémorisée par onglet** : saisie dans `#apiKeyInput` (`type="password"`), stockée dans `sessionStorage` sous la clé `oam_api_key`.
  - Requêtes JSON : envoyée via l'en-tête `Authorization: Bearer <clé>`.
  - Tuiles MapLibre : injectée dynamiquement par `transformRequest` pour toute requête vers `window.location.origin`.
  - Prévisualisation SVG statique (`Static Map`) : transmise via `&key=<clé>` dans l'URL de `<img id="staticPreview">` afin que le navigateur puisse charger l'image nativement.
- **Carte MapLibre GL JS (`maplibre-gl@4.7.1`)** : initialisée sur Bamako (`center: [-8.0028, 12.6392]`, `zoom: 12`) avec le style `/v1/maps/styles/dark`.
- **Capture interactive par clic** : cliquer n'importe où sur la carte copie `lat,lng` (à 5 décimales) dans le premier champ coordonnée actif (`at`, `center`, `near` ou `from`).
- **Tracé automatique (`plotOnMap`)** : affiche jusqu'à 15 marqueurs (`#10b981`), une polyligne `oam-play-line` (4 px) pour `Directions` / `Optimize`, des polygones `oam-play-fill` / `oam-play-line` pour `Isochrone`, ou recentre sur `d.location` pour `Reverse`.
- **Bouton `Copy cURL`** : copie dans le presse-papiers la commande `curl` exacte équivalente (avec `-H "Authorization: Bearer ..."` si une clé est renseignée).
- **Mise en page responsive** : grille split à deux colonnes basculant sur un empilement vertical sous `900px` (`@media (max-width: 900px)`).

### 1.2 Les 8 Onglets Préconfigurés

| Onglet | Endpoint `/v1` interrogé | Champs & valeurs par défaut | Rendu carte / sortie |
|---|---|---|---|
| **Geocode** | `GET /v1/geocode` | `q` (`Badalabougou`), `country` (`ml`), `lang` (`fr`) | Liste de marqueurs + JSON |
| **Reverse** | `GET /v1/geocode/reverse` | `at` (`12.6392,-8.0028`), `lang` (`fr`), `detail` (`address`) | Marqueur + recentrage zoom `14` |
| **Directions** | `GET /v1/navigation` | `from` (`12.6392,-8.0028`), `to` (`12.6525,-7.9885`), `mode` (`motorcycle` défaut), `avoid` | Tracé GeoJSON (`oam-play-line`) |
| **Isochrone** | `GET /v1/isochrone` | `center` (`12.6392,-8.0028`), `contours` (`5,10,15`), `mode` (`motorcycle`) | Polygones semi-transparents |
| **Places** | `GET /v1/places` | `near` (`12.6392,-8.0028`), `q` (`pharmacy`), `radius` (`2500`), `openNow` | Jusqu'à 15 marqueurs POI |
| **Optimize** | `GET /v1/optimize` | `waypoints` (`12.6392,-8.0028;12.652,-7.989;12.625,-8.015`), `mode` (`motorcycle`) | Tournée ordonnée (`d.route`) |
| **Static Map** | `GET /v1/maps/static` | `center`, `zoom` (`13`), `size` (`640x420`), `theme` (`light`/`dark`), `markers` | Aperçu image `#staticPreview` |
| **Transit** | `GET /v1/transit/plan` | `from` (`14.671,-17.442`, Dakar), `to` (`14.666,-17.435`), `depart_at` (`08:00:00`) | Itinéraires JSON dans `#jsonOut` |

---

## 2. Documentation OpenAPI / Swagger (`/v1/docs`)

Le Playground pointe directement vers `/v1/docs` via le lien `Swagger Docs` dans son en-tête. La configuration Swagger est isolée dans [src/bootstrap/swagger.ts](../../src/bootstrap/swagger.ts) et s'appuie sur `@nestjs/swagger` ([package.json](../../package.json)) pour documenter de façon interactive :

- les contrôleurs publics `/v1/*` (paramètres `lat,lng`, énumérations de modes, en-têtes `Authorization` / `X-API-Key`, enveloppes `{ data, meta }`),
- les contrôleurs d'administration `/v1/admin/geo/*` (protégés par `X-Admin-Token` / Bearer `OAM_ADMIN_TOKEN`).

---

## 3. Système de Design & Kit de Marque ([brand/](../../brand))

> [!NOTE]
> Le dossier [brand/](../../brand) rassemble l'identité visuelle complète d'OpenAfricaMaps et l'ensemble de ses livrables multi-plateformes, indexés par [brand/README.md](../../brand/README.md).

### 3.1 Documents Sources & Concept Fondateur

Quatre fichiers à la racine de [brand/](../../brand) gouvernent l'ensemble des déclinaisons :

1. **[brand/BRAND.md](../../brand/BRAND.md)** : règles de marque destinées aux contributeurs et aux agents IA, fondées sur le concept **« Quartier »** : *« Un point latérite posé dans le contour d'un quartier : OpenAfricaMaps sait dire où l'on est, même là où les rues n'ont pas de nom. »*
2. **[brand/DESIGN.md](../../brand/DESIGN.md)** : fiche de direction artistique détaillant les **3 thèmes** (`Clair`, `Sombre`, `Black`), l'équilibre chromatique **`60/30/10`**, les exigences d'accessibilité **WCAG**, la typographie, les rayons de bordure et le mouvement.
3. **[brand/decisions.md](../../brand/decisions.md)** : historique des décisions graphiques validées durant la conception du kit.
4. **[brand/tokens.json](../../brand/tokens.json)** : source unique de vérité au format **W3C Design Tokens (DTCG)**, utilisée pour générer les déclinaisons CSS, Tailwind, iOS et Android.

### 3.2 Palette (3 Thèmes), Règles WCAG, Typographie & Mouvement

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

Les intégrations web prêtes à l'emploi incluent [brand/web/tokens.css](../../brand/web/tokens.css) (compatible Tailwind CSS v4), [brand/web/tailwind.theme.css](../../brand/web/tailwind.theme.css) et [brand/web/tailwind.preset.js](../../brand/web/tailwind.preset.js) (preset Tailwind v3 : `presets: [require('./tailwind.preset.js')]`).

### 3.3 Construction du Logo & Variantes Vectorielles

Selon la charte ([brand/DESIGN.md](../../brand/DESIGN.md) et [brand/BRAND.md](../../brand/BRAND.md)), le symbole repose sur une **grille `8 × 8`**, avec l'unité **`X = 2,2` unités de grille** (diamètre du point latérite), une **zone de protection minimale de `1 X`** sur les quatre côtés et les **tailles minimales** suivantes : **`25 mm`** (impression, logo horizontal), **`120 px`** (écran, logo horizontal) et **`16 px`** (symbole seul). Les SVG de [brand/logos/svg/](../../brand/logos/svg) font foi et sont déclinés en **11 variantes** :

- **Empilés** (`3`) : `empile-clair`, `empile-sombre`, `empile-sombre-monochrome`
- **Horizontaux** (`5`) : `horizontal-blanc`, `horizontal-clair`, `horizontal-noir`, `horizontal-sombre`, `horizontal-sombre-monochrome`
- **Symboles seuls** (`3`) : `symbole`, `symbole-sombre`, `symbole-sombre-monochrome`

Chaque variante existe en **5 formats** sous `brand/logos/` : `svg/` (source vectorielle), `png/` (fond transparent, `1024 px` sur le plus grand côté), `webp/` (web allégé), `avif/` (compression maximale) et `pdf/` (impression vectorielle).

### 3.4 Inventaire des Livrables par Plateforme ([brand/README.md](../../brand/README.md))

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
