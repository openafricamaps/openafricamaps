// Copie le moteur de carte de la version web dans `mobile/web/maplibre/`.
// Sans lui, le SDK Flutter le chargerait depuis un CDN.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';

const from = new URL('../node_modules/maplibre-gl/', import.meta.url);
const to = new URL('../mobile/web/maplibre/', import.meta.url);

// La version que le SDK attend, écrite dans `OamMap.webEngineFolder`.
const WANTED = '6.16.0';
const { version } = JSON.parse(readFileSync(new URL('package.json', from), 'utf8'));
if (version !== WANTED) throw new Error(`maplibre-gl ${WANTED} attendu, ${version} trouvé.`);

mkdirSync(to, { recursive: true });
const files = ['maplibre-gl.mjs', 'maplibre-gl-shared.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css'];
for (const file of files) copyFileSync(new URL(`dist/${file}`, from), new URL(file, to));
copyFileSync(new URL('LICENSE.txt', from), new URL('LICENSE.txt', to));
console.log(`Moteur de carte ${version} copié dans mobile/web/maplibre/.`);
