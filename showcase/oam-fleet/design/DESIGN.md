# L'identité d'OAM-Fleet

**La bande du chronotachygraphe.** Dans la cabine d'un camion, un appareil trace la journée sur un papier gradué de zéro à vingt-quatre heures : conduite, arrêt, vitesse. Toute l'interface vient de ce papier. La journée d'un véhicule est toujours une bande, dans la liste du direct, sur sa fiche et dans l'historique, avec la même échelle et les mêmes signes.

## Les quatre idées

| Idée | Où on la voit |
| :--- | :--- |
| **La bande** de 24 heures | Liste du direct, fiche du véhicule, historique, statistiques |
| **Le papier gradué**, des traits fins toutes les heures, plus longs toutes les six | Fond des bandes, en-têtes, page de connexion |
| **Le relevé**, chiffres à chasse fixe et alignés | Vitesse, plaque, heure, distance |
| **Le pupitre**, une colonne pétrole sombre, toujours à gauche | Navigation |

## Couleurs

Le pétrole agit, l'ardoise porte, et trois signaux seulement parlent d'un véhicule. Un signal a toujours une forme en plus de sa couleur.

| Rôle | Clair | Sombre | Sens |
| :--- | :--- | :--- | :--- |
| Fond | `#e9eff0` | `#0a1518` | Ardoise très pâle, puis presque noire |
| Surface | `#fbfcfc` | `#112126` | Ce qui se lit ou se touche |
| Encre | `#0f2329` | `#e2ecee` | Le texte |
| Encre douce | `#4a6068` | `#9ab0b6` | Le détail |
| Pétrole | `#0b5563` | `#62c3d1` | L'action principale, le tracé d'un trajet |
| Pupitre | `#07323b` | `#071a1f` | La navigation |
| Roule | `#0b7a55` | `#4fcf9f` | Flèche pleine |
| Au ralenti | `#97590a` | `#eeb35a` | Anneau |
| Arrêté | `#566c75` | `#94aab1` | Carré |
| Sans nouvelles, alerte | `#b23a22` | `#ff947d` | Cercle barré, hachures |

Chaque texte a un contraste d'au moins 4,5:1 avec son fond. Les valeurs sont dans `resources/css/app.css`, et nulle part ailleurs : la carte les lit aussi.

## Lettres

Une paire dessinée ensemble (SIL OFL) : **Spline Sans** pour les mots, **Spline Sans Mono** pour les relevés. Une plaque, une heure, une vitesse ou une distance sont toujours dans la seconde : elles s'alignent d'une ligne à l'autre et ne sautent pas quand elles changent en direct.

## Huit heures par jour

- Rien ne clignote. Une alerte nouvelle entre une fois, puis reste posée.
- Un véhicule glisse d'une position à l'autre en une seconde, et saute si la personne a demandé moins de mouvement.
- Le fond n'est jamais blanc pur ni noir pur.
- Une ligne de la liste fait 60 px : la flotte se parcourt sans défiler longtemps.
- La liste dit tout ce que la carte montre. La carte est un confort, jamais la seule source.

## Formes

Rayon de 4 px pour ce qui se touche, 6 px pour une surface : c'est un instrument, pas un jouet. Aucune ombre, sauf sous ce qui flotte au-dessus de la carte.
