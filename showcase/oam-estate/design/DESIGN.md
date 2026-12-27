# L'identité d'OAM-Estate

**La plaque de porte.** À Bamako, chaque maison porte une plaque émaillée : un numéro clair sur un fond vert olive, et un filet fin à l'intérieur du bord. C'est elle qui dit « c'est ici ». L'interface part de cet objet, posé sur la couleur du banco, la terre dont on fait les murs.

## Les règles

| Idée | Où on la voit |
| :--- | :--- |
| **La plaque** porte ce qui identifie un bien : son prix, son numéro | Listes, fiche, relecture |
| **Le filet** est à l'intérieur du bord, jamais à l'extérieur | La plaque, l'icône de l'application |
| **L'olive agit, le banco attire l'œil** | Olive : boutons et choix. Banco : une baisse de prix, l'épingle choisie, un trajet |
| **Rien ne flotte** | Aucune ombre. Une surface, un trait d'un point, ou de l'espace |
| **Une approximation se voit** | Un cercle sur la carte et la mention « Position approximative », jamais une épingle précise |

## Couleurs

| Rôle | Clair | Sombre | Noir (OLED) |
| :--- | :--- | :--- | :--- |
| Fond | `#F4F5F0` | `#14160F` | `#000000` |
| Surface | `#FFFFFF` | `#1C1F16` | `#0E100A` |
| Creux | `#E9EBE2` | `#262A1E` | `#1B1E14` |
| Encre | `#1E2118` | `#ECEDE2` | idem |
| Encre douce | `#5A5F50` | `#A9AE9B` | idem |
| Trait | `#D9DCCF` | `#34392A` | `#2C3022` |
| Bord d'un champ | `#868C78` | `#777D69` | idem |
| Olive | `#4F5B2A` | `#C2CE8F` | idem |
| Plaque et filet | `#4F5B2A`, `#A9B67C` | `#55622E`, `#96A567` | idem |
| Banco | `#9C4A24` | `#E59B75` | idem |
| Refus | `#A3271F` | `#F0948A` | idem |

Les mêmes valeurs sont dans trois fichiers, un par écran. Aucun autre fichier n'écrit une couleur :

- Android : `android/app/src/main/kotlin/org/openafricamaps/estate/ui/theme/Colors.kt`
- iOS : `ios/App/Design/Tokens.swift`
- Console : `console/src/app/globals.css`

Un texte tient au moins 4,5:1 sur son fond, un bord de champ 3:1.

## Lettres et icônes

- **Overpass**, dessinée d'après les lettres des panneaux routiers : lisible de loin, et ses chiffres s'alignent. Quatre graisses, embarquées dans les applications.
- **Iconsax**, en traits par défaut, pleine pour ce qui est actif. `fonts/icons.json` donne le code de chaque icône. La console utilise Lucide.
- Pas de point médian entre deux informations : une virgule, comme on parle.

## Mouvement et toucher

- 48 points au moins pour ce qui se touche.
- Des fondus courts. Rien ne bouge si le téléphone demande moins d'animations.
- Un chargement montre la forme de ce qui arrive, pas une roue.
- Une vibration légère confirme un favori et la fin d'un contour ; sur iOS, un choix aussi, comme dans les applications d'Apple. Aucune pour une erreur : la phrase suffit.
- Le retour est toujours la même flèche, au même endroit.

## Images de la démonstration

Façades, chambres et terrains sont dessinés par `server/.../demo/Pictures.kt`. Chacun porte « Démo : image dessinée ». Une vraie photo d'un vrai logement tromperait.
