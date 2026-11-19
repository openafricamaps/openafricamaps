# OpenAfricaMaps · kit de marque pour agents

> À lire avant de produire quoi que ce soit au nom de la marque (écran, post, document, code).
> Les valeurs exactes sont dans `tokens.json`, les logos dans `logos/`.

## Concept

Quartier — Un point latérite posé dans le contour d'un quartier : OpenAfricaMaps sait dire où l'on est, même là où les rues n'ont pas de nom.

## Couleurs

| Token | Nom | HEX | Rôle | Part | CMJN | Règle |
|---|---|---|---|---|---|---|
| `surface` | fond | `#FBF5F4` | Fond de page ; découpes du logo | 60 % | 0 2 3 2 |  |
| `onSurface` | texte | `#241C19` | Texte principal ; encre du logo | 30 % | 0 22 31 86 |  |
| `onSurfaceVariant` | texte secondaire | `#786F6C` | Texte secondaire, légendes | dans les 30 % | 0 7 10 53 |  |
| `primary` | couleur de marque | `#C4502A` | Couleur de marque : boutons, liens ; couleur principale du logo | 10 % | 0 59 79 23 |  |
| `onPrimary` | texte sur la couleur de marque | `#FFFFFF` | Texte et icônes posés sur la couleur de marque | sur la couleur de marque | 0 0 0 0 |  |
| `outlineVariant` | filets et bordures | `#E3D5D1` | Séparateurs décoratifs (sans exigence de contraste) | dans les 30 % | 0 6 8 11 |  |

CMJN approché, converti directement du RVB : à faire recaler par l'imprimeur avec son profil d'impression.

### Règle de couleur validée

60 / 30 / 10 : 60 % fond ivoire (#FBF5F4, ou #16110F en sombre), 30 % encre (#241C19) pour le texte et les formes, 10 % latérite (#C4502A) réservée aux liens, boutons, marqueurs de position et itinéraire actif. Texte courant jamais en latérite sous 18 px sur fond clair ; erreurs en rouge-rose distinct doublé d'une icône ; pas de dégradé.

Cette règle prime sur les contrastes calculés.

### Texte : combinaisons calculées (WCAG)

- Autorisé (≥ 4,5:1) : `onSurface` sur `surface` : 15,5:1 · `onSurfaceVariant` sur `surface` : 4,5:1
- Interdit pour du texte (< 3:1) : `onPrimary` sur `surface` : 1,1:1 · `outlineVariant` sur `surface` : 1,3:1
- Entre 3:1 et 4,5:1 : grands titres (≥ 24 px) seulement.

## Typographie

| Token | Famille | Graisses | Usage | Source |
|---|---|---|---|---|
| `titre` | Readex Pro | 600 | titres | [Google Fonts](https://fonts.googleapis.com/css2?family=Readex+Pro:wght@600&family=Fira+Sans:wght@400;600&family=Fira+Code:wght@400&display=swap) |
| `corps` | Fira Sans | 400, 600 | texte courant | [Google Fonts](https://fonts.googleapis.com/css2?family=Readex+Pro:wght@600&family=Fira+Sans:wght@400;600&family=Fira+Code:wght@400&display=swap) |

- Échelle : base 16 px, ratio 1,4 → 12 px / 14 px / 16 px / 24 px / 40 px / 64 px

## Logos

| Fichier | Quand l'utiliser |
|---|---|
| `logos/svg/symbole-sombre.svg` | Symbole seul : petits formats, sur fond sombre (fond inclus) |
| `logos/svg/symbole-sombre-monochrome.svg` | Symbole seul monochrome clair, sur fond sombre (fond inclus) |
| `logos/svg/symbole.svg` | Symbole seul : petits formats, sur fond clair |
| `logos/svg/empile-sombre.svg` | Format carré, sur fond sombre (fond inclus) |
| `logos/svg/empile-sombre-monochrome.svg` | Format carré monochrome clair, sur fond sombre (fond inclus) |
| `logos/svg/empile-clair.svg` | Format carré, sur fond clair |
| `logos/svg/horizontal-blanc.svg` | Une seule couleur, en blanc (fond foncé inclus) |
| `logos/svg/horizontal-noir.svg` | Une seule couleur, en noir : impression, tampon |
| `logos/svg/horizontal-sombre.svg` | Logo principal, sur fond sombre (fond inclus) |
| `logos/svg/horizontal-sombre-monochrome.svg` | Une seule couleur claire, sur fond sombre (fond inclus) |
| `logos/svg/horizontal-clair.svg` | Logo principal, sur fond clair |

- **Unité** : X = diamètre du point latérite (2,2 unités de grille)
- **Zone de protection** : 1 X sur les quatre côtés
- **Tailles minimales** : 25 mm print (logo horizontal) ; 120 px écran (logo horizontal) ; 16 px symbole seul

## Fichiers du kit

- `BRAND.md` : ce document.
- `tokens.json` : couleurs, polices, tailles au format W3C Design Tokens.
- `logos/` : SVG vectoriels, zone de protection incluse dans le cadre.
