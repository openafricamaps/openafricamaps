/** Ce que l'application ajoute à l'`OamMap` du SDK. */

const isDark = () => document.documentElement.classList.contains('dark');

export const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Écrit le thème de la page dans les cartes pas encore ouvertes. */
export function themeMaps() {
    for (const element of document.querySelectorAll('[data-oam-map]')) {
        if (element.oamMap) continue;
        const settings = JSON.parse(element.dataset.oamMap);
        element.dataset.oamMap = JSON.stringify({ ...settings, theme: isDark() ? 'dark' : 'light' });
    }
}

/**
 * Attend la carte de `root`, puis suit le thème de la page.
 * `onDraw` est rappelée après chaque changement de thème : il efface ce que
 * l'application a dessiné elle-même dans MapLibre.
 */
export function withMap(root, { onOpen, onDraw, onError }) {
    const element = root.querySelector('[data-oam-map]');
    const stops = [];
    const open = (map) => {
        const engine = map.maplibre;
        if (!engine) return;
        const draw = () => onDraw?.(map, engine);
        stops.push(map.on('error', () => onError?.()));
        // Après le SDK, qui remet ses propres couches au même moment.
        const restyled = () => setTimeout(() => map.maplibre && draw());
        stops.push(
            map.on('ready', () => {
                draw();
                engine.on('style.load', restyled);
                onOpen(map, engine);
            }),
        );
        let dark = isDark();
        const watcher = new MutationObserver(() => {
            if (isDark() === dark) return;
            dark = isDark();
            map.setTheme(dark ? 'dark' : 'light');
        });
        watcher.observe(document.documentElement, { attributeFilter: ['class'] });
        stops.push(() => watcher.disconnect());
    };
    if (element.oamMap) {
        open(element.oamMap);
    } else {
        const created = ({ target, detail }) => target === element && open(detail.map);
        document.addEventListener('oam-map:created', created);
        stops.push(() => document.removeEventListener('oam-map:created', created));
    }
    return () => stops.splice(0).forEach((stop) => stop());
}

/** Les signes de `design/DESIGN.md`, en image : une forme et une couleur par état. */
const SIGNS = {
    moving(pen) {
        pen.moveTo(0, -17);
        pen.lineTo(12, 13);
        pen.lineTo(0, 7);
        pen.lineTo(-12, 13);
        pen.closePath();
    },
    idling: (pen) => pen.arc(0, 0, 11, 0, 7),
    stopped: (pen) => pen.roundRect(-9, -9, 18, 18, 3),
    silent: (pen) => pen.arc(0, 0, 11, 0, 7),
};
const TINTS = { moving: 'moving', idling: 'idling', stopped: 'stopped', silent: 'lost' };

function sign(name) {
    const size = 52;
    const canvas = Object.assign(document.createElement('canvas'), { width: size * 2, height: size * 2 });
    const pen = canvas.getContext('2d');
    pen.scale(2, 2);
    pen.translate(size / 2, size / 2);
    pen.lineJoin = 'round';
    pen.beginPath();
    SIGNS[name](pen);
    pen.lineWidth = name === 'idling' || name === 'silent' ? 12 : 6;
    pen.strokeStyle = color('surface');
    pen.stroke();
    pen.fillStyle = pen.strokeStyle = color(TINTS[name]);
    if (name === 'idling' || name === 'silent') {
        pen.fillStyle = color('surface');
        pen.fill();
        pen.lineWidth = 5;
        pen.stroke();
        if (name === 'silent') {
            pen.beginPath();
            pen.moveTo(-8, 8);
            pen.lineTo(8, -8);
            pen.stroke();
        }
    } else {
        pen.fill();
    }
    return pen.getImageData(0, 0, size * 2, size * 2);
}

/** `fit` du SDK n'a pas de zoom maximal : sur des points presque confondus, il montrerait un mur. */
export function showPoints(map, points, options) {
    const [latitudes, longitudes] = [points.map(([latitude]) => latitude), points.map(([, longitude]) => longitude)];
    const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)];
    const [west, east] = [Math.min(...longitudes), Math.max(...longitudes)];
    return Math.max(north - south, east - west) < 0.008
        ? map.moveTo([(south + north) / 2, (west + east) / 2], { zoom: 15, durationMs: options?.durationMs })
        : map.fit(points, options);
}

/**
 * Les véhicules, dans une couche MapLibre : les marqueurs du SDK sont des
 * ronds, sans forme ni direction.
 */
export function drawVehicles(engine, features) {
    for (const name of Object.keys(SIGNS)) {
        if (engine.hasImage(name)) engine.removeImage(name);
        engine.addImage(name, sign(name), { pixelRatio: 2 });
    }
    if (engine.getSource('vehicles')) return;
    engine.addSource('vehicles', { type: 'geojson', data: features });
    engine.addLayer({
        id: 'vehicle-picked',
        type: 'circle',
        source: 'vehicles',
        filter: ['get', 'picked'],
        paint: { 'circle-radius': 24, 'circle-color': color('petrol'), 'circle-opacity': 0.22, 'circle-stroke-width': 2, 'circle-stroke-color': color('petrol') },
    });
    const fonts = engine.getStyle().layers.map((layer) => layer.layout?.['text-font']);
    engine.addLayer({
        id: 'vehicles',
        type: 'symbol',
        source: 'vehicles',
        layout: {
            'icon-image': ['get', 'sign'],
            'icon-rotate': ['get', 'turn'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'symbol-sort-key': ['case', ['get', 'picked'], 1, 0],
            'text-field': ['get', 'name'],
            'text-font': fonts.find((font) => /Medium|Regular/.test(JSON.stringify(font ?? ''))) ?? ['Noto Sans Regular'],
            'text-size': 13,
            'text-anchor': 'top',
            'text-offset': [0, 1.35],
            'text-optional': true,
        },
        paint: { 'text-color': color('ink'), 'text-halo-color': color('surface'), 'text-halo-width': 2 },
    });
    engine.on('mouseenter', 'vehicles', () => (engine.getCanvas().style.cursor = 'pointer'));
    engine.on('mouseleave', 'vehicles', () => (engine.getCanvas().style.cursor = ''));
}

export const collection = (features = []) => ({ type: 'FeatureCollection', features });

export const vehicleFeature = ({ id, name, at, sign: icon, heading, picked }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: at },
    properties: { id, name, sign: icon, turn: icon === 'moving' ? (heading ?? 0) : 0, picked: Boolean(picked) },
});
