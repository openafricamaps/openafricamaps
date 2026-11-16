# Polices et icônes de la carte

Servies par l'API sous `/static/maps/` (voir `serveMapAssets` dans
`src/bootstrap/http-config.ts`) : ce sont les `glyphs` et le `sprite` des styles.

## `fonts/` — polices (glyphes PBF)

Noto Sans (Regular, Italic, Bold), sous licence SIL Open Font License 1.1, au
format glyphes de MapLibre. Seules les plages utiles à OpenAfricaMaps sont gardées :

| Plage Unicode | Contenu |
|---|---|
| `0-255` | Latin de base et Latin-1 (français) |
| `256-511` | Latin étendu A et B (bambara : ŋ, ɲ…) |
| `512-767` | Latin étendu B, alphabet phonétique (ɛ, ɔ) |
| `768-1023` | Diacritiques combinants |
| `7680-7935` | Latin étendu additionnel |
| `8192-8447`, `8448-8703` | Ponctuation générale, symboles |

Une plage absente donne un 404, que MapLibre tolère : seuls les caractères
concernés manquent. Pour en ajouter (arabe, par exemple), déposer le fichier
`<début>-<fin>.pbf` dans le dossier de chaque police.

## `sprites/oam/` — icônes

`sprite.png/json` et `sprite@2x.png/json` : l'icône `park` (un arbre), utilisée
par le style « réaliste ». Dessinée pour OpenAfricaMaps, sans ressource tierce. Pour en
ajouter, ajouter l'image au PNG et sa position au JSON, aux deux résolutions.
