import { color, collection, drawVehicles, showPoints, vehicleFeature, withMap } from './map';
import { exactTime, time } from './say';

const DAY = 86_400;

/** Une journée rejouée. `track` : [secondes depuis minuit, longitude, latitude, km/h]. */
export default (day) => {
    let map;
    let engine;
    let stops = [];
    let frame;
    let last;

    return {
        ...day,
        at: 0,
        trip: null,
        playing: false,
        rate: 60,
        mapFailed: false,

        init() {
            this.start();
            stops = [
                withMap(this.$root, {
                    onOpen: (opened) => {
                        map = opened;
                        engine = map.maplibre;
                        this.draw();
                        this.frame(0);
                    },
                    onDraw: (_, drawing) => drawVehicles(drawing, this.cursor()),
                    onError: () => (this.mapFailed = true),
                }),
                this.$wire.$on('day-loaded', ({ day: next }) => {
                    this.pause();
                    Object.assign(this, next);
                    this.trip = null;
                    this.start();
                    this.draw();
                    this.frame();
                }),
            ];
            this.$watch('at', () => this.place());
            this.$watch('trip', () => this.draw());
        },

        destroy() {
            stops.forEach((stop) => stop?.());
            cancelAnimationFrame(frame);
        },

        start() {
            this.at = this.trips[0]?.from ?? this.track[0]?.[0] ?? 0;
        },

        // ── La bande ───────────────────────────────────────────────

        share: (seconds) => `${(seconds / DAY) * 100}%`,
        clock(seconds) {
            return exactTime(this.midnight + seconds * 1000);
        },
        hour(seconds) {
            return time(this.midnight + seconds * 1000);
        },

        /** La vitesse la plus haute de chaque tranche de cinq minutes. */
        get profile() {
            const steps = new Array(288).fill(0);
            for (const [at, , , speed] of this.track) {
                const step = Math.min(287, Math.floor(at / 300));
                steps[step] = Math.max(steps[step], speed);
            }
            return `M0 100 ${steps.map((speed, step) => `V${100 - Math.min(100, (speed / this.top) * 100)} H${(step + 1) * 5}`).join(' ')} V100 Z`;
        },

        get top() {
            return Math.max(this.limit * 1.25, ...this.track.map(([, , , speed]) => speed));
        },

        seek(event) {
            const box = event.currentTarget.getBoundingClientRect();
            this.at = Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * DAY);
        },

        choose(id) {
            const trip = this.trips.find((one) => one.id === id);
            this.trip = this.trip === id ? null : id;
            if (this.trip) this.at = trip.from;
            this.frame();
        },

        // ── Le rejeu ───────────────────────────────────────────────

        /** La position juste avant le curseur, et la suivante. */
        around() {
            let low = 0;
            let high = this.track.length - 1;
            while (low < high) {
                const middle = Math.ceil((low + high) / 2);
                if (this.track[middle][0] <= this.at) low = middle;
                else high = middle - 1;
            }
            return [this.track[low], this.track[low + 1]];
        },

        get speed() {
            const [before, after] = this.around();
            // Entre deux positions éloignées, on ne sait pas.
            if (!before || before[0] > this.at || (after && after[0] - before[0] > 900 && this.at - before[0] > 60)) return null;
            return before[3];
        },

        toggle() {
            if (this.playing) return this.pause();
            const end = this.end();
            if (this.at >= end) this.at = this.trips.find(({ id }) => id === this.trip)?.from ?? this.track[0]?.[0] ?? 0;
            this.playing = true;
            last = performance.now();
            const step = (now) => {
                if (!this.playing) return;
                let next = this.at + ((now - last) / 1000) * this.rate;
                last = now;
                // Personne ne regarde un camion garé pendant six heures : on passe au trajet suivant.
                if (!this.trip && !this.trips.some(({ from, to }) => next >= from && next <= to)) {
                    next = this.trips.find(({ from }) => from > next)?.from ?? this.end();
                }
                this.at = Math.min(next, this.end());
                if (this.at >= this.end()) this.pause();
                else frame = requestAnimationFrame(step);
            };
            frame = requestAnimationFrame(step);
        },

        pause() {
            this.playing = false;
            cancelAnimationFrame(frame);
        },

        end() {
            return this.trips.find(({ id }) => id === this.trip)?.to ?? this.trips.at(-1)?.to ?? this.track.at(-1)?.[0] ?? 0;
        },

        // ── La carte ───────────────────────────────────────────────

        cursor() {
            const [before, after] = this.around();
            if (!before) return collection();
            const part = after && after[0] - before[0] < 900 ? Math.min(1, Math.max(0, (this.at - before[0]) / (after[0] - before[0] || 1))) : 0;
            const at = part ? [before[1] + (after[1] - before[1]) * part, before[2] + (after[2] - before[2]) * part] : [before[1], before[2]];
            const flat = Math.cos((at[1] * Math.PI) / 180);
            const heading = after ? (Math.atan2((after[1] - before[1]) * flat, after[2] - before[2]) * 180) / Math.PI : 0;
            return collection([vehicleFeature({ id: 'cursor', name: '', at, sign: before[3] >= 5 ? 'moving' : 'stopped', heading, picked: true })]);
        },

        place() {
            engine?.getSource('vehicles')?.setData(this.cursor());
        },

        raw(from, to) {
            return this.track.filter(([at]) => at >= from && at <= to).map(([, longitude, latitude]) => [latitude, longitude]);
        },

        draw() {
            if (!map) return;
            const line = (id, points, tint, width) => points.length > 1 && { id, points, color: color(tint), width };
            const lines = [...this.trips]
                .sort((a, b) => (a.id === this.trip) - (b.id === this.trip))
                .flatMap((trip) => {
                    const tint = this.trip && this.trip !== trip.id ? 'line-strong' : 'petrol';
                    const width = this.trip === trip.id ? 6 : 4;
                    return trip.lines?.length
                        ? trip.lines.map((coordinates, index) => line(`${trip.id}-${index}`, coordinates.map(([x, y]) => [y, x]), tint, width))
                        : [line(trip.id, this.raw(trip.from, trip.to), tint, width)];
                });
            map.setLines([...lines, ...this.fast(line)].filter(Boolean));
            const chosen = this.trips.find(({ id }) => id === this.trip);
            const ends = chosen ? [chosen] : this.trips.length ? [{ ...this.trips.at(-1), start: this.trips[0].start }] : [];
            map.setMarkers(
                ends.flatMap(({ start, stop, open }) => [
                    { id: 'start', point: start, label: 'Départ', color: color('moving') },
                    { id: 'stop', point: stop, label: open ? 'Dernière position' : 'Arrivée', color: color('ink') },
                ]),
            );
            this.place();
            engine.moveLayer('vehicles');
        },

        /** Les passages au-dessus de la limite. */
        fast(line) {
            const runs = [];
            let run = null;
            for (const [at, longitude, latitude, speed] of this.track) {
                if (speed <= this.limit) {
                    run = null;
                } else {
                    if (!run || at - run.at > 120) runs.push((run = { points: [] }));
                    run.at = at;
                    run.points.push([latitude, longitude]);
                }
            }
            return runs.map(({ points }, index) => line(`fast-${index}`, points, 'lost', 7));
        },

        frame(durationMs = 600) {
            const chosen = this.trips.find(({ id }) => id === this.trip);
            const points = chosen ? this.raw(chosen.from, chosen.to) : this.track.map(([, longitude, latitude]) => [latitude, longitude]);
            if (map && points.length) showPoints(map, points, { padding: 56, durationMs });
        },
    };
};
