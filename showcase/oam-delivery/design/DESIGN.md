# L'identité d'OAM-Delivery

**L'émail des cuvettes du marché.** À Bamako, la nourriture se vend et se porte dans de grandes cuvettes émaillées : un fond crème, un bord de couleur, et un filet fin que le peintre passe à l'intérieur du bord. Toute l'interface vient de cet objet, vu de dessus.

## Les quatre idées

| Idée | Où on la voit |
| :--- | :--- |
| **La cuvette** contient tout ce qui se vend | Les commerces, les métiers, les produits sans photo, les repères de la carte |
| **Le liseré**, un filet clair à 5 px du bord | Les boutons principaux, l'en-tête, les bons de commande, l'onglet actif |
| **La plaque émaillée**, bissap et crème | Le haut de chaque écran, l'annonce de la prochaine manœuvre |
| **Le bord qui se remplit** | L'avancée d'une préparation, d'une livraison, le temps qui reste pour accepter une course |

Une tournée est une **chaîne de cuvettes** : la première est grande, les suivantes attendent, reliées par un trait.

## Couleurs

Une seule couleur parle : le bissap. Les deux autres disent un état, jamais un décor.

| Rôle | Clair | Sombre | Sens |
| :--- | :--- | :--- | :--- |
| Fond | `#faf2e8` | `#1a0911` | L'émail, puis le bissap presque noir |
| Surface | `#fffdf8` | `#27101a` | Ce qui se touche ou se lit |
| Encre | `#2b0e1b` | `#f8e9e3` | Le texte |
| Encre douce | `#6d5059` | `#c9a9b2` | Le détail |
| Bissap | `#7a1240` | `#f08bb0` | L'action principale |
| Plaque | `#6a0f37` | `#4b0a27` | L'en-tête |
| Bord et liseré | `#7a1240`, `#b5476f` | `#c14a78`, `#e88bad` | Les cuvettes |
| Feuille | `#1f6b4a` | `#7fcf9f` | Ouvert, prêt, prendre, remettre, le livreur |
| Argile | `#94430f` | `#f0ab72` | Attend, en retard, à encaisser |
| Erreur | `#a8241c` | `#ff9d8f` | Refus, panne |

Un troisième thème, **Noir**, met le fond à `#000000` pour les écrans OLED et les batteries fatiguées.

Tous les textes ont un contraste d'au moins 4,5:1, et tous les traits qui portent un sens, 3:1. `mobile/test/colors_test.dart` le vérifie pour les trois thèmes.

Les valeurs sont dans deux fichiers, et nulle part ailleurs : `console/src/app/globals.css` et `mobile/lib/utils/theme/design_tokens.dart`.

## Lettres

Une seule famille variable, **Anek Latin** (SIL OFL), tenue de trois façons :

| Emploi | Largeur, graisse | Pour |
| :--- | :--- | :--- |
| Enseigne | 118 %, 700 | Les titres, les noms de commerces : comme peints sur une devanture |
| Texte | 100 %, 400 à 600 | Tout le reste |
| Numéro | 78 %, 700, chiffres alignés | Numéros de commande, prix, distances, code de remise : hauts, étroits, lisibles de loin |

La police n'a pas les lettres ɛ, ɔ, ɲ et ŋ du bambara. Une traduction demandera une police de secours.

## Trois lecteurs, trois distances

- **Au comptoir, à deux mètres.** Le numéro d'un bon fait 58 px, les plats 22 px. Une commande nouvelle a un liseré plein ; en cuisine, il s'efface. Un son court annonce une commande, et se coupe.
- **Au guidon, d'un coup d'œil.** La flèche et la distance d'abord, le nom de la rue ensuite. Une seule action par écran, haute de 60 px, en bas. Le code se tape sur des touches de 60 px de haut, qui prennent toute la largeur.
- **Chez le client, sans se presser.** Les cuvettes donnent faim, le prix se lit ligne par ligne, et le code de remise reste visible jusqu'à la porte.

## Formes et mouvement

Rayons : 12 px pour ce qui se touche, 18 px pour une surface, 22 px pour une plaque, un cercle pour ce qui se mange. Aucune ombre : une surface plus claire, un trait ou de l'espace séparent.

Le mouvement est vif et sans rebond : 140 ms pour un appui, 260 ms pour un écran, 700 ms pour un bord qui se remplit. Si le téléphone ou le navigateur demande moins d'animations, rien ne bouge.

## Dessins

`node design/motifs.mjs` dessine les 31 illustrations en SVG, avec un hasard reproductible : le même script redonne les mêmes fichiers. `node design/icons.mjs` en tire l'icône de l'application pour le web, Android et iOS. Il n'y a aucune photo : un commerce peut envoyer les siennes, et ses produits gardent leur cuvette en attendant.

## À ne pas faire

- Une ombre, un dégradé, une lueur.
- Une carte dans une carte : la page est déjà en émail.
- Du bissap pour un simple décor : il montre où toucher.
- Une couleur seule pour un état : le mot ou l'icône est toujours là.
- Un émoji.
- « Bientôt disponible », ou un bouton qui ne fait rien.
