/**
 * Les illustrations du projet : `node design/motifs.mjs`.
 *
 * Tout est vu de dessus, dans une cuvette émaillée, comme au marché. Les dessins
 * sont faits ici, avec des formes simples : aucune photo, aucune image reprise.
 * Licence Apache-2.0, comme le reste.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const RIM = '#7a1240';
const LINE = '#b5476f';
const ENAMEL = '#fffaf1';
const SHADE = '#f1e3d3';

/** Hasard reproductible : relancer le script redonne les mêmes fichiers. */
function dice(seed) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}
const f = (value) => Number(value.toFixed(1));
const circle = (x, y, r, fill, more = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${more}/>`;
const ellipse = (x, y, rx, ry, turn, fill, more = '') =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" transform="rotate(${f(turn)} ${f(x)} ${f(y)})"${more}/>`;
const box = (x, y, w, h, r, turn, fill, more = '') =>
  `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${fill}" transform="rotate(${f(turn)} ${f(x)} ${f(y)})"${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const stroke = (d, color, width, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;

/** Des points jetés dans un disque. */
function scatter(count, radius, seed, draw, cx = 60, cy = 60) {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, index) => {
    const angle = roll() * Math.PI * 2;
    const far = Math.sqrt(roll()) * radius;
    return draw(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far, roll, index);
  }).join('');
}
/** Des objets en rond, plus un au milieu. */
function ring(count, radius, draw, start = 0) {
  return Array.from({ length: count }, (_, index) => {
    const angle = start + (index / count) * Math.PI * 2;
    return draw(60 + Math.cos(angle) * radius, 60 + Math.sin(angle) * radius, (angle * 180) / Math.PI, index);
  }).join('');
}

const grains = (colors, count, radius, seed, size = 2.3) =>
  scatter(count, radius, seed, (x, y, roll, index) =>
    ellipse(x, y, size, size * 0.45, roll() * 180, colors[index % colors.length]),
  );
const leaf = (x, y, size, turn, fill = '#2f7d4f', vein = '#1f5b38') =>
  `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(turn)})">` +
  path(`M0 ${-size}C${f(size * 0.75)} ${f(-size * 0.4)} ${f(size * 0.6)} ${f(size * 0.6)} 0 ${size}C${f(-size * 0.6)} ${f(size * 0.6)} ${f(-size * 0.75)} ${f(-size * 0.4)} 0 ${-size}Z`, fill) +
  stroke(`M0 ${f(-size * 0.7)}V${f(size * 0.8)}`, vein, 1) +
  '</g>';
const tomato = (x, y, r) =>
  circle(x, y, r, '#d63c26') +
  circle(x - r * 0.3, y - r * 0.35, r * 0.28, '#ee7257') +
  Array.from({ length: 5 }, (_, i) => ellipse(x + Math.cos((i * 72 * Math.PI) / 180) * r * 0.28, y + Math.sin((i * 72 * Math.PI) / 180) * r * 0.28, r * 0.3, r * 0.1, i * 72, '#2f7d4f')).join('');
const fish = (y, turn, body, belly) =>
  `<g transform="rotate(${turn} 60 60)">` +
  path(`M22 ${y}C34 ${y - 17} 66 ${y - 18} 84 ${y - 3}L98 ${y - 13}C95 ${y - 3} 95 ${y + 3} 98 ${y + 13}L84 ${y + 3}C66 ${y + 18} 34 ${y + 17} 22 ${y}Z`, body) +
  path(`M26 ${y + 1}C38 ${y + 13} 64 ${y + 13} 80 ${y + 2}C62 ${y + 5} 42 ${y + 5} 26 ${y + 1}Z`, belly) +
  [46, 56, 66].map((x) => stroke(`M${x} ${y - 11}q5 11 0 21`, '#6b3a22', 1.6, ' opacity=".55"')).join('') +
  circle(32, y - 3, 2.6, '#fff8ec') + circle(32, y - 3, 1.3, '#2b0a1a') +
  '</g>';
const glass = (x, y, r, drink, light) =>
  circle(x, y, r, '#ffffff') + circle(x, y, r * 0.86, drink) + ellipse(x - r * 0.25, y - r * 0.3, r * 0.42, r * 0.2, -35, light, ' opacity=".7"');

const MOTIFS = {
  rice: () =>
    circle(60, 60, 41, '#d8662c') +
    grains(['#f0994f', '#e67f36', '#f7b36d', '#c9541f'], 230, 39, 11) +
    box(47, 51, 20, 14, 5, -18, '#6f3418') + box(48, 50, 13, 5, 2.5, -18, '#94502b') +
    box(72, 47, 17, 13, 5, 24, '#7a3b1c') +
    [[70, 72, 20], [76, 69, 20]].map(([x, y, t]) => ellipse(x, y, 9, 4.4, t, '#f08a24')).join('') +
    path('M42 70c2-7 13-8 16-1 2 7-6 11-10 9s-7-3-6-8Z', '#a8c66c') + stroke('M46 73q4-4 9-4M50 77q2-4 5-8', '#7da347', 1.3) +
    ellipse(60, 85, 8, 2.6, -8, '#c2261c'),
  to: () =>
    circle(60, 60, 41, '#4f7a3a') +
    scatter(38, 38, 5, (x, y, roll) => circle(x, y, 1.2 + roll() * 1.8, roll() > 0.5 ? '#6d9a4c' : '#3a5f2a')) +
    [[46, 50], [72, 47], [60, 71]].map(([x, y]) => ellipse(x, y, 16.5, 14.5, 12, '#e9dcc0') + ellipse(x - 4, y - 4, 7, 4.5, -20, '#f8efda')).join('') +
    [[36, 76], [84, 70], [59, 31]].map(([x, y]) => box(x, y, 12, 9, 3.5, x, '#7a3b1c')).join(''),
  grill: () =>
    circle(60, 60, 41, '#f3e3c8') +
    [-22, 0, 22].map((offset) =>
      `<g transform="rotate(-24 60 60)">` + stroke(`M19 ${60 + offset}H101`, '#b98a55', 2.4) +
      [34, 48, 62, 76].map((x, i) => box(x, 60 + offset, 11.5, 13, 3.5, 0, i % 2 ? '#7a3417' : '#93461f') + stroke(`M${x - 3} ${56 + offset}v8M${x + 2} ${56 + offset}v8`, '#4c1d0b', 1.4)).join('') +
      box(86, 60 + offset, 5, 11, 2, 0, '#c2261c') + '</g>',
    ).join('') + leaf(38, 86, 7, 60) + ellipse(84, 34, 6, 3, 30, '#b5476f'),
  fish: () =>
    circle(60, 60, 41, '#f3e3c8') + fish(60, -28, '#a4602f', '#d79a5f') +
    [[40, 34], [48, 29], [82, 86]].map(([x, y]) => circle(x, y, 6.5, '#e8a9c0') + circle(x, y, 4.3, '#f8dde6') + circle(x, y, 2, '#e8a9c0')).join('') +
    path('M76 82a9 9 0 0 1 9-9l0 9Z', '#e9c23b') + leaf(35, 80, 6, 30) + leaf(30, 71, 5, -10),
  attieke: () =>
    circle(60, 60, 41, '#efdca8') + grains(['#f8ecc6', '#e2c680', '#fff6da'], 260, 39, 3, 1.7) +
    `<g transform="translate(6 -6)">` + path('M36 58c8-13 30-14 42-3l9-7c-1 7-1 11 1 17l-10-5c-13 10-33 9-42-2Z', '#a4602f') + path('M40 60c10 7 24 7 34 1-12 2-24 2-34-1Z', '#d79a5f') + circle(44, 56, 1.8, '#2b0a1a') + '</g>' +
    [[45, 80], [54, 84], [64, 83]].map(([x, y], i) => circle(x, y, 5.2, i % 2 ? '#d63c26' : '#e25a40') + circle(x, y, 2.6, '#f3947c')).join('') +
    [[76, 74], [81, 68]].map(([x, y]) => circle(x, y, 4.6, '#7aa65a') + circle(x, y, 3, '#cfe0b4')).join(''),
  stew: () =>
    circle(60, 60, 41, '#a2481c') + scatter(34, 37, 8, (x, y, roll) => circle(x, y, 1 + roll() * 2.4, '#c9682d', ' opacity=".8"')) +
    path('M21 60a39 39 0 0 1 39-39c4 12 5 30-3 42s-24 10-36-3Z', '#fff6e6') + grains(['#ffffff', '#f1e0c4'], 60, 15, 21, 2.1).replace(/<ellipse /g, '<ellipse opacity=".9" ') +
    [[70, 46, 20], [80, 62, -15], [64, 74, 40], [48, 82, 5]].map(([x, y, t]) => box(x, y, 14, 11, 4, t, '#5f2a12')).join('') + leaf(82, 80, 6, 40),
  bread: () =>
    circle(60, 60, 41, '#f6e7cf') +
    [[-15, 0], [0, -3], [15, 2]].map(([offset, shift]) =>
      `<g transform="rotate(38 60 60) translate(${shift} ${offset})">` + box(60, 60, 74, 13.5, 6.7, 0, '#c67a33') + box(60, 58.4, 68, 7, 3.5, 0, '#dc9a52') +
      [38, 50, 62, 74].map((x) => stroke(`M${x} 63l7-7`, '#f6dcae', 2.6)).join('') + '</g>',
    ).join(''),
  cake: () =>
    circle(60, 60, 41, '#f8e9dc') + circle(60, 60, 31, '#8d4a22') + circle(60, 60, 27, '#fdf3e4') +
    ring(8, 20, (x, y) => circle(x, y, 3.8, '#b81f4c') + circle(x - 1, y - 1.2, 1.1, '#f08fae')) +
    path('M60 60L60 29A31 31 0 0 1 86.8 44.5Z', '#f8e9dc') + path('M62 57L66 33A27 27 0 0 1 84 46Z', '#c98a55') + circle(60, 60, 6, '#8d4a22'),
  juice: () =>
    circle(60, 60, 41, '#f6e7e4') + glass(48, 50, 19, '#9c0f43', '#d8527f') + glass(76, 70, 16, '#e0a43a', '#f7d58b') +
    leaf(47, 47, 5.5, 40, '#4c9a63') + leaf(54, 52, 5, 110, '#4c9a63') +
    [[34, 80], [42, 86], [82, 38]].map(([x, y], i) => ring(5, 0, () => '').concat(Array.from({ length: 5 }, (_, k) => ellipse(x + Math.cos(k * 1.257) * 4.2, y + Math.sin(k * 1.257) * 4.2, 4, 2.1, k * 72, i % 2 ? '#7a1240' : '#9c0f43')).join(''), circle(x, y, 1.8, '#f3b5c9'))).join(''),
  milk: () =>
    circle(60, 60, 41, '#d9b27c') + circle(60, 60, 37, '#fffdf8') + stroke('M36 58c6-13 26-19 40-9s8 28-6 30-26-6-22-15 16-9 19-2-4 9-7 7', '#eee3d0', 3.4) +
    scatter(26, 11, 14, (x, y) => circle(x, y, 1.9, '#c99a55'), 47, 72) + leaf(80, 50, 5.5, 60, '#4c9a63'),
  eggs: () =>
    circle(60, 60, 41, '#e9d8bb') +
    [[43, 43], [60, 38], [77, 45], [38, 61], [56, 58], [74, 63], [48, 78], [67, 80]].map(([x, y], i) => ellipse(x, y, 8.4, 10.4, 12 * (i % 3) - 12, i % 3 ? '#f7e3cd' : '#e4b892') + ellipse(x - 2.4, y - 3.4, 2.4, 3.2, -20, '#fffaf1', ' opacity=".8"')).join(''),
  tomato: () => circle(60, 60, 41, '#f6e2cc') + ring(6, 25, (x, y) => tomato(x, y, 13.2), 0.3) + tomato(60, 60, 14.5),
  onion: () =>
    circle(60, 60, 41, '#f3e4dc') +
    [[45, 46, 14], [75, 47, 13], [40, 74, 12], [66, 72, 15.5], [86, 70, 9]].map(([x, y, r], i) => circle(x, y, r, i % 2 ? '#a93b69' : '#8f2654') + circle(x, y, r * 0.72, i % 2 ? '#c96d92' : '#b5476f') + circle(x, y, r * 0.44, '#e8b1c6') + circle(x, y, r * 0.16, '#fff3f0')).join(''),
  mango: () =>
    circle(60, 60, 41, '#f4e6cb') +
    [[45, 48, -35], [74, 45, 25], [42, 73, 15], [70, 74, -20]].map(([x, y, t], i) => ellipse(x, y, 17, 12.4, t, i % 2 ? '#ee9a2c' : '#e6802a') + ellipse(x - 4, y - 3.4, 8, 5, t, '#f7bd55') + ellipse(x + 7, y + 4, 5, 3.4, t, i % 2 ? '#c94b2a' : '#7ea547', ' opacity=".75"')).join('') + leaf(58, 58, 8, 70),
  plantain: () =>
    circle(60, 60, 41, '#f4e6cb') +
    [0, 1, 2, 3].map((i) => `<g transform="rotate(${-30 + i * 6} 60 60) translate(0 ${-20 + i * 13})">` + path('M28 56C38 74 80 76 95 55c1-3 5-3 4 1C88 88 36 88 24 60c-1-4 2-7 4-4Z', i % 2 ? '#e8b52f' : '#d9a01f') + stroke('M32 63c14 14 42 15 58 2', '#a87412', 1.4) + circle(26, 57, 2.6, '#5b3a12') + '</g>').join(''),
  greens: () =>
    circle(60, 60, 41, '#e6eccf') + ring(9, 25, (x, y, angle, i) => leaf(x, y, 13, angle + 90, i % 2 ? '#2f7d4f' : '#46945c', '#1d5735')) + ring(5, 10, (x, y, angle) => leaf(x, y, 11, angle + 60, '#5fae6b', '#2f7d4f'), 0.5) +
    stroke('M52 60h16M54 64h12', '#c08a4f', 3),
  sack: () =>
    circle(60, 60, 41, '#d9b27c') + ring(16, 38, (x, y, angle) => box(x, y, 7, 11, 3, angle + 90, '#c79a5f')) + circle(60, 60, 32, '#fff7e8') + grains(['#ffffff', '#efdfc2', '#f9efdb'], 190, 30, 9) +
    path('M66 50c10-6 24 0 22 10-2 9-14 9-20 4-5-4-7-11-2-14Z', '#a9683a') + ellipse(76, 58, 8, 4.4, 14, '#fff7e8') + box(94, 71, 20, 6, 3, 38, '#8b5430'),
  oil: () =>
    circle(60, 60, 41, '#efe3cd') + box(60, 61, 46, 54, 9, 0, '#e7ad2a') + box(60, 61, 37, 45, 6, 0, '#f3c654') + box(60, 41, 26, 8, 4, 0, '#fffaf1') + circle(75, 37, 7, '#7a1240') + circle(75, 37, 3.6, '#b5476f') +
    path('M60 55c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17Z', '#fffaf1') + path('M56 72a4 4 0 0 0 4 5', 'none') ,
  soap: () =>
    circle(60, 60, 41, '#dfe9e4') + box(48, 55, 34, 25, 5, -14, '#cfa75f') + box(47, 53.4, 26, 16, 3, -14, '#e2c07f') + box(72, 70, 32, 23, 5, 18, '#7ea08d') + box(71, 68.6, 24, 14, 3, 18, '#9fbcab') +
    scatter(16, 36, 31, (x, y, roll) => circle(x, y, 2 + roll() * 3.6, '#ffffff', ' opacity=".75"')),
  cement: () =>
    circle(60, 60, 41, '#d8cfc6') + box(60, 60, 52, 62, 5, -12, '#b9a48f') + box(60, 60, 45, 55, 3, -12, '#cdbba8') + box(60, 57, 45, 19, 0, -12, '#7a1240') +
    `<g transform="rotate(-12 60 57)">` + stroke('M46 57h28M50 52.5h20M50 61.5h20', '#fffaf1', 2.4) + '</g>' + scatter(24, 9, 6, (x, y) => circle(x, y, 1.5, '#8f8378'), 84, 86),
  tools: () =>
    circle(60, 60, 41, '#e4dbd0') + `<g transform="rotate(-38 60 60)">` + box(60, 48, 70, 6.4, 3, 0, '#b07a43') + box(30, 48, 14, 24, 3, 0, '#5d5a63') + box(27, 48, 5, 24, 2, 0, '#7d7a84') + '</g>' +
    `<g transform="rotate(34 60 60)">` + box(66, 74, 58, 6, 3, 0, '#7a1240') + path('M20 74c0-9 9-12 20-10v20c-11 2-20-1-20-10Z', '#8d8a94') + '</g>',
  parcel: () =>
    circle(60, 60, 41, '#efe3cd') + box(60, 60, 54, 48, 3, -9, '#c48a4d') + box(60, 60, 54, 48, 3, -9, 'none', ' stroke="#9b6532" stroke-width="2"') +
    `<g transform="rotate(-9 60 60)">` + box(60, 60, 8, 48, 0, 0, '#7a1240') + box(60, 60, 54, 8, 0, 0, '#7a1240') + path('M60 60c-4-14-18-14-16-6 1 5 9 6 16 6ZM60 60c4-14 18-14 16-6-1 5-9 6-16 6Z', '#b5476f') + circle(60, 60, 4, '#5a0c30') + box(75, 74, 14, 9, 1, 0, '#fffaf1') + '</g>',
};

/** Les colis, les véhicules et la maison, pour l'application : vus de dessus eux aussi. */
const PLACES = {
  carton: () =>
    circle(60, 60, 41, '#efe3cd') + '<g transform="rotate(7 60 60)">' + box(60, 60, 58, 50, 2.5, 0, '#c99556') + path('M31 60h58v22.5q0 2.5-2.5 2.500h-53q-2.5 0-2.5-2.500Z', '#bb8546') +
    stroke('M31.5 60h57', '#8a5a2b', 1.8) + box(60, 60, 58, 50, 2.5, 0, 'none', ' stroke="#8a5a2b" stroke-width="2"') + box(60, 60, 11, 50, 0, 0, '#ecd9ae') + stroke('M60 38v44', '#d9bf8a', 1.2) +
    box(78, 74, 13, 10, 1, 0, '#fffaf1') + stroke('M74 72h8M74 75.500h5', '#b39a8c', 1.3) + stroke('M39 53v-8m-3 3.5 3-3.5 3 3.500M46 53v-8m-3 3.5 3-3.5 3 3.5', '#8a5a2b', 1.6) + '</g>',
  sacks: () =>
    circle(60, 60, 41, '#efe3cd') +
    [[45, 62, -13], [76, 58, 9]].map(([x, y, turn]) =>
      `<g transform="rotate(${turn} ${x} ${y})">` + path(`M${x - 13} ${y - 27}q13 4 26 0 4 27 0 54-13-4-26 0-4-27 0-54Z`, '#fffaf1', ' stroke="#b39a8c" stroke-width="2" stroke-linejoin="round"') +
      stroke(`M${x - 11} ${y - 21}q11 3 22 0M${x - 11} ${y + 21}q11-3 22 0`, '#7a1240', 1.8, ' stroke-dasharray="2.6 3.2"') + ellipse(x, y, 7.5, 10, 0, '#e4efe4') +
      [[-2.5, -3, 20], [2.5, -1, -25], [-1, 4, 60]].map(([dx, dy, a]) => ellipse(x + dx, y + dy, 1.3, 3.2, a, '#1f6b4a')).join('') + '</g>').join(''),
  fridge: () =>
    circle(60, 60, 41, '#dcebdc') + '<g transform="rotate(-10 60 60)">' + box(60, 60, 40, 66, 5, 0, '#fffaf1', ' stroke="#8d8490" stroke-width="2"') + box(60, 72, 34, 36, 3, 0, '#e9e4e6') + box(60, 39.5, 34, 18, 3, 0, '#e9e4e6') +
    stroke('M40.5 51.500h39', '#8d8490', 2) + stroke('M47 36v8M47 60v13', '#7a1240', 3.4) + box(70, 34.5, 9, 3.4, 1.2, 0, '#b5476f') + stroke('M53 88h14', '#c9c1c6', 2) + '</g>',
  moto: () =>
    circle(60, 60, 41, '#dcebdc') + box(60, 32, 7, 19, 3.5, 0, '#2b0e1b') + box(60, 90, 8, 17, 4, 0, '#2b0e1b') +
    stroke('M40 41q8 5 20 4 12 1 20-4', '#5d5a63', 4) + circle(39, 40.5, 3.4, '#2b0e1b') + circle(81, 40.5, 3.4, '#2b0e1b') +
    path('M53 42h14l3 16-4 14H54l-4-14Z', '#1f6b4a') + ellipse(60, 47, 5, 4, 0, '#fff3c9') + box(60, 60, 12, 16, 6, 0, '#2b0e1b') +
    box(60, 80, 30, 24, 4, 0, '#7a1240') + box(60, 80, 24, 18, 2.5, 0, 'none', ' stroke="#f3b5c9" stroke-width="1.4"') + circle(60, 80, 4.6, '#fffaf1'),
  tricycle: () =>
    circle(60, 60, 41, '#dcebdc') + box(60, 28, 7, 15, 3.5, 0, '#2b0e1b') + stroke('M43 37q8 4 17 3.4 9 .6 17-3.4', '#5d5a63', 3.6) + box(60, 43, 13, 15, 5, 0, '#1f6b4a') +
    box(37, 80, 6, 16, 3, 0, '#2b0e1b') + box(83, 80, 6, 16, 3, 0, '#2b0e1b') + box(60, 74, 40, 40, 4, 0, '#7a1240') + box(60, 74, 33, 33, 2.5, 0, '#c79a5f') +
    [64, 74, 84].map((y) => box(60, y, 33, 1.6, 0, 0, '#a07642')).join('') + box(52, 70, 13, 14, 2, 8, '#efdfc2') + box(68, 79, 12, 13, 2, -12, '#f7e3cd'),
  car: () =>
    circle(60, 60, 41, '#dcebdc') + [[43, 42], [77, 42], [43, 79], [77, 79]].map(([x, y]) => box(x, y, 6, 14, 3, 0, '#2b0e1b')).join('') +
    box(60, 60, 34, 68, 12, 0, '#7a1240') + path('M47 48q13-7 26 0l-2.5 9h-21Z', '#cfe3ea') + path('M49 79h22l2 6q-13 5-26 0Z', '#cfe3ea') + box(60, 67.6, 22, 19, 4, 0, '#94305c') +
    circle(49, 29.4, 2.6, '#fff3c9') + circle(71, 29.4, 2.6, '#fff3c9'),
  truck: () =>
    circle(60, 60, 41, '#dcebdc') + [[41, 34], [79, 34], [41, 70], [79, 70], [41, 86], [79, 86]].map(([x, y]) => box(x, y, 6, 12, 3, 0, '#2b0e1b')).join('') +
    box(60, 33, 36, 22, 7, 0, '#7a1240') + box(60, 29, 28, 7, 3, 0, '#cfe3ea') + box(60, 70, 40, 48, 3, 0, '#efe3cd') + box(60, 70, 40, 48, 3, 0, 'none', ' stroke="#b39a8c" stroke-width="2"') +
    [56, 66, 76, 86].map((y) => stroke(`M42 ${y}h36`, '#cdb79f', 1.6)).join(''),
  /** Le livreur lui-même, pendant le guidage : la pointe montre où il va. */
  cap: () => circle(60, 60, 41, '#1f6b4a') + path('M60 24 86 90 60 76 34 90Z', '#fffaf1'),
  door: () =>
    circle(60, 60, 41, '#f6e3e2') + path('M60 30 90 55v7H30v-7Z', '#7a1240') + box(60, 73, 46, 30, 2, 0, '#fffaf1') + stroke('M60 30 90 55M60 30 30 55', '#94305c', 3) +
    box(60, 76, 15, 24, 2, 0, '#b5476f') + circle(64.5, 77, 1.5, '#fffaf1') + box(43, 71, 8, 9, 1, 0, '#cfe3ea') + box(77, 71, 8, 9, 1, 0, '#cfe3ea'),
};

/** La cuvette : un bord bissap, un liseré, l'émail, et son creux. */
function basin(content) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240">` +
    circle(60, 60, 58, RIM) + circle(60, 60, 53.6, ENAMEL) +
    `<circle cx="60" cy="60" r="50.6" fill="none" stroke="${LINE}" stroke-width="1.1"/>` +
    circle(60, 60, 46.5, SHADE) + circle(60, 61.4, 44.6, ENAMEL) +
    content +
    `<path d="M22 40A43 43 0 0 1 47 19" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".55"/>` +
    '</svg>\n'
  );
}

const targets = ['console/public/motifs', 'mobile/assets/motifs'].map((folder) => new URL(`../${folder}/`, import.meta.url));
for (const target of targets) mkdirSync(target, { recursive: true });
for (const [name, draw] of Object.entries(MOTIFS)) {
  for (const target of targets) writeFileSync(new URL(`${name}.svg`, target), basin(draw()));
}
for (const [name, draw] of Object.entries(PLACES)) writeFileSync(new URL(`${name}.svg`, targets[1]), basin(draw()));
console.log(`${Object.keys(MOTIFS).length + Object.keys(PLACES).length} illustrations.`);
