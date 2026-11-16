# Map fonts and sprites

Served by the API under `/static/maps/` (see `serveMapAssets` in
`src/bootstrap/http-config.ts`): the `glyphs` and `sprite` of the map styles.

Copied from [`protomaps/basemaps-assets`](https://github.com/protomaps/basemaps-assets)
at pinned commit `028c18f713baecad011301ff7a69acc39bcc2ae7`.

## Fonts (`fonts/`)

Noto Sans (`Regular`, `Medium`, `Italic`), SIL Open Font License 1.1
([`OFL.txt`](fonts/OFL.txt)), as MapLibre glyph ranges. Only the ranges useful
for Africa are kept:

| Unicode range | Content |
|---|---|
| `0-255` | Basic Latin and Latin-1 (French, Portuguese) |
| `256-511` | Latin Extended A and B (Bambara, Wolof, Hausa: ŋ, ɲ, ɓ, ɗ) |
| `512-767` | Latin Extended B, IPA extensions (ɛ, ɔ) |
| `768-1023` | Combining diacritics |
| `1536-1791`, `1792-2047`, `2048-2303` | Arabic, Arabic Supplement, Arabic Extended-A/B (Ajami), N'Ko |
| `4608-4863`, `4864-5119` | Ethiopic and Ethiopic Supplement (Amharic, Tigrinya, Oromo) |
| `7680-7935` | Latin Extended Additional (Yoruba, Igbo, Ewe) |
| `8192-8447`, `8448-8703` | General punctuation, currency, symbols |
| `11264-11519`, `11520-11775` | Latin Extended-C, Coptic, Tifinagh, Ethiopic Extended |
| `42240-42495`, `42496-42751`, `42752-43007`, `43776-44031` | Vai, Bamum, Latin Extended-D/E, Ethiopic Extended-A |
| `64256-64511`, `64512-64767`, `64768-65023`, `65024-65279` | Arabic Presentation Forms A and B |

Both OpenAfricaMaps styles and Protomaps styles use these fonts. A missing
range answers 404, which MapLibre tolerates.

## Sprites (`sprites/protomaps/`)

Protomaps v4 spritesheets (`light`, `dark`, `white`, `grayscale`, `black` at 1x
and 2x), derived from `tangrams/icons` under the MIT license.
