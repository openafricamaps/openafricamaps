# Map fonts

Served by the API under `/static/maps/fonts/` (see `serveMapAssets` in
`src/bootstrap/http-config.ts`): the `glyphs` of the map styles.

Noto Sans (Regular, Italic, Bold), SIL Open Font License 1.1, as MapLibre glyph
ranges. Only the ranges OpenAfricaMaps needs are kept:

| Unicode range | Content |
|---|---|
| `0-255` | Basic Latin and Latin-1 (French, Portuguese) |
| `256-511` | Latin Extended A and B (Bambara, Wolof, Hausa: ŋ, ɲ, ɓ, ɗ) |
| `512-767` | Latin Extended B, IPA extensions (ɛ, ɔ) |
| `768-1023` | Combining diacritics |
| `7680-7935` | Latin Extended Additional (Yoruba, Vietnamese-style dots) |
| `8192-8447`, `8448-8703` | General punctuation, symbols |

A missing range answers 404, which MapLibre tolerates: only those characters
are missing. Arabic (`1536-1791`) and Ethiopic (`4608-4991`) are not bundled
yet; the styles fall back to Latin names (`name:latin`) meanwhile. To add a
range, drop `<start>-<end>.pbf` into each font directory.
