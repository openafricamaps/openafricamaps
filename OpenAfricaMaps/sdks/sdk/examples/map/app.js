import { OamClient } from '/sdk/index.js';
import { OamMap } from '/sdk/map/index.js';

const query = new URLSearchParams(location.search);
const oam = new OamClient({
  // Without `?api=`, the small pretend service of serve.mjs.
  baseUrl: query.get('api') ?? `http://localhost:${Number(location.port) + 1}`,
  apiKey: query.get('key') ?? 'demo-key',
});

const center = [12.6392, -8.0028];
const shops = [
  { id: 'a', point: [12.65, -8.0], label: 'Boutique' },
  { id: 'b', point: [12.6286, -8.0337], label: '<b>Marché</b>' },
  { id: 'c', point: [12.6601, -7.9733], label: 'Atelier', color: '#0F766E' },
];
const route = [center, [12.6447, -7.9995], [12.65, -7.98], [12.6601, -7.9733]];

const map = new OamMap('#map', {
  client: oam,
  center,
  zoom: 13,
  theme: 'light',
  lang: 'fr',
});
map.setZones([
  {
    id: 'zone',
    rings: [
      [
        [12.62, -8.02],
        [12.62, -7.99],
        [12.64, -7.99],
        [12.64, -8.02],
        [12.62, -8.02],
      ],
    ],
    color: '#2563EB',
  },
]);
map.setLines([{ id: 'route', points: route }]);
map.setMarkers(shops);
map.setPosition(center);

const $ = (id) => document.getElementById(id);
const say = (text) => ($('log').textContent = text);
const at = ({ latitude, longitude }) =>
  `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

map.on('ready', () => say('Carte prête'));
map.on('click', (point) => say(`Clic : ${at(point)}`));
map.on('longpress', (point) => say(`Appui long : ${at(point)}`));
map.on('markerclick', (marker) => say(`Marqueur : ${marker.label}`));
map.on('usermove', () => say('Carte déplacée à la main'));
map.on('error', (error) => say(`Erreur : ${error.message}`));

let dark = false;
let french = true;
$('in').onclick = () => map.zoomBy(1);
$('out').onclick = () => map.zoomBy(-1);
$('fit').onclick = () =>
  map.fit([...shops.map((shop) => shop.point), ...route]);
$('go').onclick = () => map.moveTo(center);
$('theme').onclick = () => map.setTheme((dark = !dark) ? 'dark' : 'light');
$('lang').onclick = () => map.setLang((french = !french) ? 'fr' : 'en');
$('destroy').onclick = () => {
  map.destroy();
  say('Carte fermée');
};

// For the console of the browser.
window.map = map;
