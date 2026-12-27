// Les icônes de l'application, tirées du même dessin que celle de la console.
//   node design/icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const sharp = createRequire(new URL('../api/package.json', import.meta.url))('sharp');
const mobile = new URL('../mobile/', import.meta.url);

const HEART = 'M32 45c-9-5-13-11-13-17 0-4 3-7 6.5-7 3 0 5 1.5 6.5 4 1.5-2.5 3.5-4 6.5-4 3.5 0 6.5 3 6.5 7 0 6-4 12-13 17Z';
const basin = (rim) =>
  `<circle cx="32" cy="32" r="31" fill="${rim}"/><circle cx="32" cy="32" r="25" fill="#fffaf1"/>` +
  `<circle cx="32" cy="32" r="21.5" fill="none" stroke="#b5476f" stroke-width="1.6"/><path d="${HEART}" fill="#7a1240"/>`;
/** `share` : la place que prend la cuvette dans le carré. */
const icon = (share, background) => {
  const side = 64 / share;
  const edge = (side - 64) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-edge} ${-edge} ${side} ${side}">` +
      (background ? `<rect x="${-edge}" y="${-edge}" width="${side}" height="${side}" fill="${background}"/>` : '') +
      basin(background ? '#94305c' : '#7a1240') +
      '</svg>',
  );
};
const PLATE = '#6a0f37';

async function write(path, size, svg, { opaque = false } = {}) {
  const file = new URL(path, mobile);
  mkdirSync(new URL('.', file), { recursive: true });
  let image = sharp(svg, { density: Math.ceil((72 * size) / 40) }).resize(size, size);
  if (opaque) image = image.flatten({ background: PLATE }).removeAlpha();
  writeFileSync(file, await image.png({ compressionLevel: 9 }).toBuffer());
}

const jobs = [
  write('web/favicon.png', 32, icon(1)),
  write('web/icons/Icon-192.png', 192, icon(1)),
  write('web/icons/Icon-512.png', 512, icon(1)),
  write('web/icons/Icon-maskable-192.png', 192, icon(0.72, PLATE)),
  write('web/icons/Icon-maskable-512.png', 512, icon(0.72, PLATE)),
];
for (const [name, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const folder = `android/app/src/main/res/mipmap-${name}`;
  jobs.push(write(`${folder}/ic_launcher.png`, 48 * scale, icon(0.94)));
  // Une icône adaptative : 108 dp, dont le masque ne garde à coup sûr que 66.
  jobs.push(write(`${folder}/ic_launcher_foreground.png`, 108 * scale, icon(0.58)));
}
const IOS = {
  'Icon-App-20x20': [1, 2, 3],
  'Icon-App-29x29': [1, 2, 3],
  'Icon-App-40x40': [1, 2, 3],
  'Icon-App-60x60': [2, 3],
  'Icon-App-76x76': [1, 2],
  'Icon-App-83.5x83.5': [2],
  'Icon-App-1024x1024': [1],
};
for (const [name, scales] of Object.entries(IOS)) {
  const side = Number(name.match(/x([\d.]+)$/)[1]);
  for (const scale of scales) {
    // Apple refuse toute transparence dans une icône.
    jobs.push(
      write(`ios/Runner/Assets.xcassets/AppIcon.appiconset/${name}@${scale}x.png`, Math.round(side * scale), icon(0.78, PLATE), {
        opaque: true,
      }),
    );
  }
}
await Promise.all(jobs);
console.log(`${jobs.length} icônes.`);
