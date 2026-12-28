# L'interface d'OAM-Fleet

**Tout vient de [Flux](https://fluxui.dev).** Une table, une carte, une liste, un champ, un état : c'est un composant Flux de la version gratuite. La carte vient du SDK d'OpenAfricaMaps. Le reste ne se dessine pas à la main.

## La règle

1. Chercher d'abord le composant dans la [documentation de Flux](https://fluxui.dev/components).
2. S'il existe, l'utiliser tel quel, avec ses propriétés (`variant`, `size`, `color`, `icon`).
3. S'il n'existe pas dans la version gratuite, composer avec ceux qui existent. Pas de CSS maison, pas de dessin en `<div>`.

Les classes Tailwind servent à placer (grille, espace, largeur, colonne cachée sur un téléphone), pas à dessiner.

| Besoin | Composant |
| :--- | :--- |
| Des lignes à comparer | `flux:card` et `flux:table bleed` |
| Une liste à parcourir | `flux:item.group` et `flux:item` |
| Un état, une échéance, un compte | `flux:badge`, avec une icône |
| Un choix parmi peu | `flux:radio.group`, en `segmented`, `pills` ou `buttons` |
| Un choix parmi beaucoup | `flux:select` |
| Une proportion | `flux:progress` |
| Un message qui reste | `flux:callout` |
| Un message qui passe | `Flux::toast()` |
| Un titre, un texte, un lien | `flux:heading`, `flux:text`, `flux:link` |

Les composants Blade de `resources/views/components` assemblent des composants Flux qui reviennent souvent : `x-page`, `x-section`, `x-empty`, `x-sign`, `x-expiry`.

## Ce que Flux n'a pas en version gratuite

| Absent | À la place |
| :--- | :--- |
| Graphique | Une table avec une barre `flux:progress` par jour |
| Onglets | `flux:radio.group variant="segmented"` |
| Curseur | `flux:input type="range"` |
| Recherche avec suggestions | `flux:input` et `flux:item.group`, avec les rôles ARIA d'une « combobox » |

## Ce que le projet choisit

Flux laisse choisir la police et la couleur d'accent. Ce sont les deux seuls réglages, dans `resources/css/app.css`.

| Réglage | Clair | Sombre |
| :--- | :--- | :--- |
| Accent, le pétrole | `#0b5563` | `#62c3d1` |
| Police | Spline Sans (SIL OFL) | la même |

## L'état d'un véhicule

Il a toujours un mot et une icône en plus de sa couleur. La règle est dans `App\Fleet\Map\Presence`.

| État | Dans l'interface | Sur la carte |
| :--- | :--- | :--- |
| Roule | Vert, lecture | Flèche pleine |
| Au ralenti | Ambre, pause | Anneau |
| Arrêté | Gris, carré | Carré |
| Sans nouvelles | Rouge, signal barré | Cercle barré |

La carte est dessinée dans un canevas : elle ne lit pas les classes de Flux. Ses couleurs sont des variables dans `resources/css/app.css`, et ne servent qu'à elle.

## Huit heures par jour

- Rien ne clignote.
- Un véhicule glisse d'une position à l'autre en une seconde, et saute si la personne a demandé moins de mouvement.
- La liste dit tout ce que la carte montre. La carte est un confort, jamais la seule source.
