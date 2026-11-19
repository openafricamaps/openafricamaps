# DESIGN — OpenAfricaMaps

> Généré par Brand Designer. Décisions validées par le dev ; voir `decisions.md`.

## Couleur de marque

`#C4502A` (option « Latérite »)

## Palette (3 thèmes)

| Rôle | Clair | Sombre | Black |
|---|---|---|---|
| surface | #FBF5F4 | #16110F | #000000 |
| onSurface | #241C19 | #EDE6E4 | #E0DBDA |
| onSurfaceVariant | #786F6C | #9E9795 | #948E8D |
| primary | #C4502A | #C96A4B | #C47358 |
| onPrimary | #FFFFFF | #111111 | #111111 |
| outlineVariant | #E3D5D1 | #47403D | #332E2D |

## Polices

- Titres : **Readex Pro** (sans géométrique (display))
- Texte : **Fira Sans** (sans humaniste (texte))

| Niveau | Taille | Graisse |
|---|---|---|
| Display | 64 | 600 |
| Titre | 40 | 600 |
| Sous-titre | 24 | 600 |
| Corps | 16 | 400 |
| Code | 14 | 400 |
| Légende | 12 | 400 |

Google Fonts : https://fonts.googleapis.com/css2?family=Readex+Pro:wght@600&family=Fira+Sans:wght@400;600&family=Fira+Code:wght@400&display=swap

## Usage de la couleur

60 / 30 / 10 : 60 % fond ivoire (#FBF5F4, ou #16110F en sombre), 30 % encre (#241C19) pour le texte et les formes, 10 % latérite (#C4502A) réservée aux liens, boutons, marqueurs de position et itinéraire actif. Texte courant jamais en latérite sous 18 px sur fond clair ; erreurs en rouge-rose distinct doublé d'une icône ; pas de dégradé.

## Construction du logo

- grille : 8 × 8
- unite x : X = diamètre du point latérite (2,2 unités de grille)
- tailles min : 25 mm print (logo horizontal) ; 120 px écran (logo horizontal) ; 16 px symbole seul
- zone protection : 1 X sur les quatre côtés

## Rayons

```json
{
  "carte": 10,
  "petit": 4
}
```

## Mouvement

Sobre et rapide : 150 ms pour les états, 250 ms pour les panneaux, courbe ease-out ; pas de rebond, la carte bouge, l'interface reste calme.
