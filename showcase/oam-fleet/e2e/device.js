import { readFileSync } from 'node:fs';

const roads = JSON.parse(readFileSync(new URL('../database/seeders/data/roads.json', import.meta.url), 'utf8'));
const EARTH = 6_371_000;
const rad = (degrees) => (degrees * Math.PI) / 180;

function meters([x0, y0], [x1, y1]) {
    const part = Math.sin(rad(y1 - y0) / 2) ** 2 + Math.cos(rad(y0)) * Math.cos(rad(y1)) * Math.sin(rad(x1 - x0) / 2) ** 2;
    return 2 * EARTH * Math.asin(Math.sqrt(part));
}

/** Les positions d'un boîtier sur une vraie route, à vitesse constante, une toutes les `every` secondes. */
export function drive(road, from, { kmh = 45, every = 10 } = {}) {
    const line = roads[road];
    const step = (kmh / 3.6) * every;
    const positions = [];
    let at = from;
    let left = 0;
    for (let i = 1; i < line.length; i++) {
        const long = meters(line[i - 1], line[i]);
        while (left < long) {
            const part = left / long;
            positions.push(position(at, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * part, line[i - 1][0] + (line[i][0] - line[i - 1][0]) * part, kmh));
            at += every * 1000;
            left += step;
        }
        left -= long;
    }
    return positions;
}

export function position(at, latitude, longitude, speed = 0) {
    return { recorded_at: new Date(at).toISOString(), latitude, longitude, speed, ignition: speed > 0, accuracy: 6 };
}

/** Garé au bout de la route. */
export function park(road, from, minutes) {
    const [longitude, latitude] = roads[road].at(-1);
    return Array.from({ length: minutes }, (_, index) => position(from + index * 60_000, latitude, longitude));
}

/** Combien de temps dure la route, en millisecondes. */
export const lasts = (positions) => Date.parse(positions.at(-1).recorded_at) - Date.parse(positions[0].recorded_at);

export async function send(request, token, positions) {
    for (let i = 0; i < positions.length; i += 500) {
        const answer = await request.post('/api/v1/positions', { headers: { Authorization: `Bearer ${token}` }, data: { positions: positions.slice(i, i + 500) } });
        if (answer.status() !== 202) throw new Error(`Refusé : ${answer.status()} ${await answer.text()}`);
        const { rejected } = await answer.json();
        if (rejected.length) throw new Error(`Positions refusées : ${JSON.stringify(rejected.slice(0, 3))}`);
    }
}
