# Direction de design

| Élément | Choix | Où c'est appliqué |
|---|---|---|
| Couleur de marque | Latérite `#C4502A`, celle du logo et du site | `brandAccent` dans `lib/utils/theme/brand.dart` |
| Variante de formes | soft | `appVariant` |
| Mouvement | utilitaire : on lit l'app en conduisant, rien ne rebondit | `appMotion` |
| Police | Fira Sans, celle du site | `appFontFamily` et `pubspec.yaml` |
| Thèmes | clair, sombre, black ; la carte suit | `appThemes()` |

La carte occupe tout l'écran. Les commandes sont posées dessus : panneau en bas sur téléphone, à gauche sur grand écran. La couleur de marque est réservée au trajet, au lieu choisi et à l'action principale.

## Écrans

- **Carte** : recherche, catégories, lieu, trajet, zones à 10 et 20 min.
- **Guidage** : prochaine manœuvre en haut, temps restant en bas, consignes parlées.
- **Réglages** : thème, vibrations, voix, adresse du service.
