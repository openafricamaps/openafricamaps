import { listen } from './channel';
import { calm, collection, color, drawVehicles, showPoints, vehicleFeature, withMap } from './map';
import { distance, duration, time } from './say';

const GLIDE = 900;
/** Sans temps réel, on redemande l'état assez souvent pour rester utile. */
const POLL = { connected: 60_000, lost: 15_000 };

export default ({ organization, silence, vehicles, today, alerts, zones }) => {
    let map;
    let engine;
    let stops = [];
    let frame;
    let timer;
    /** Où chaque véhicule est dessiné, entre deux positions. */
    const drawn = new Map();

    return {
        vehicles: Object.fromEntries(vehicles.map((one) => [one.id, one])),
        today,
        alerts,
        tab: 'fleet',
        query: '',
        only: 'all',
        picked: null,
        follow: false,
        link: 'connecting',
        now: Date.now(),
        mapFailed: false,
        place: null,
        near: null,
        nearBusy: false,
        time,
        distance,

        init() {
            const wanted = new URLSearchParams(location.search).get('vehicule');
            if (this.vehicles[wanted]) this.picked = wanted;
            stops = [
                withMap(this.$root, {
                    onOpen: (opened) => this.opened(opened),
                    onDraw: (_, drawing) => {
                        drawVehicles(drawing, this.features());
                        drawing.off('click', 'vehicles', this.clicked);
                        drawing.on('click', 'vehicles', this.clicked);
                    },
                    onError: () => (this.mapFailed = true),
                }),
                listen(organization, {
                    onVehicle: (card) => this.moved(card),
                    onAlert: (alert) => this.raised(alert),
                    onLink: (link) => this.linked(link),
                }),
            ];
            const clock = setInterval(() => (this.now = Date.now()), 10_000);
            stops.push(() => clearInterval(clock));
            this.schedule();
            this.$watch('picked', () => this.redraw());
            this.$watch('now', () => this.redraw());
        },

        destroy() {
            stops.forEach((stop) => stop());
            clearTimeout(timer);
            cancelAnimationFrame(frame);
        },

        // ── Le direct ──────────────────────────────────────────────

        linked(link) {
            const back = link === 'connected' && this.link === 'lost';
            this.link = link;
            // Ce qui est passé pendant la coupure n'est pas renvoyé.
            if (back) this.refresh();
        },

        schedule() {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                if (!document.hidden) await this.refresh();
                this.schedule();
            }, POLL[this.link] ?? POLL.lost);
        },

        async refresh() {
            const fresh = await this.$wire.snapshot().catch(() => null);
            if (!fresh) return;
            this.today = fresh.today;
            this.alerts = fresh.alerts;
            this.$store.open.alerts = fresh.open;
            fresh.vehicles.forEach((card) => this.moved(card));
        },

        moved(card) {
            const before = this.vehicles[card.id];
            if (before?.seen > card.seen) return;
            this.vehicles[card.id] = card;
            this.now = Date.now();
            if (this.follow && this.picked === card.id && card.at) {
                map?.moveTo([card.at[1], card.at[0]], { durationMs: GLIDE });
            }
            this.redraw();
        },

        raised(alert) {
            if (this.alerts.some(({ id }) => id === alert.id)) return;
            this.alerts = [{ ...alert, fresh: true }, ...this.alerts].slice(0, 50);
            this.$store.open.alerts++;
        },

        async acknowledge(id) {
            await this.$wire.acknowledge(id);
            this.alerts = this.alerts.filter((alert) => alert.id !== id);
            this.$store.open.alerts = Math.max(0, this.$store.open.alerts - 1);
        },

        // ── Les mots ───────────────────────────────────────────────

        /** La même règle que `App\Fleet\Map\Presence`. */
        sign(vehicle) {
            if (!vehicle.at) return 'none';
            const quiet = (this.now - vehicle.seen) / 60_000;
            return quiet > (vehicle.motion === 'stopped' ? 1440 : silence) ? 'silent' : vehicle.motion;
        },

        says(vehicle) {
            const sign = this.sign(vehicle);
            const since = duration((this.now - vehicle.since) / 1000);
            return {
                none: 'Aucune position reçue',
                silent: `Sans nouvelles depuis ${duration((this.now - vehicle.seen) / 1000)}`,
                moving: `Roule depuis ${since}`,
                idling: `Moteur allumé, immobile depuis ${since}`,
                stopped: `Arrêté depuis ${since}`,
            }[sign];
        },

        /** La journée d'un véhicule en une ligne. */
        day(id) {
            const done = this.today[id];
            return done ? `${done.trips} trajet${done.trips > 1 ? 's' : ''}, ${distance(done.meters)}, ${duration(done.seconds)} de conduite` : 'Aucun trajet';
        },

        ago: (at, now) => (now - at < 60_000 ? 'à l’instant' : `il y a ${duration((now - at) / 1000)}`),

        get counts() {
            const counts = { all: 0, moving: 0, idling: 0, stopped: 0, silent: 0, none: 0 };
            for (const vehicle of Object.values(this.vehicles)) {
                counts.all++;
                counts[this.sign(vehicle)]++;
            }
            return counts;
        },

        get list() {
            const words = this.query.trim().toLowerCase();
            const order = ['silent', 'moving', 'idling', 'stopped', 'none'];
            return Object.values(this.vehicles)
                .filter((one) => this.only === 'all' || this.sign(one) === this.only)
                .filter((one) => !words || `${one.name} ${one.plate} ${one.driver ?? ''} ${one.place ?? ''}`.toLowerCase().includes(words))
                .sort((a, b) => order.indexOf(this.sign(a)) - order.indexOf(this.sign(b)) || a.name.localeCompare(b.name, 'fr'));
        },

        get chosen() {
            return this.vehicles[this.picked] ?? null;
        },

        pick(id) {
            this.picked = id;
            this.follow = false;
            const { at } = this.vehicles[id];
            if (at) map?.moveTo([at[1], at[0]], { zoom: 15, durationMs: 600 });
            this.$nextTick(() => this.$refs.detail?.focus());
        },

        /** Recentre sur le véhicule choisi quand on commence à le suivre. */
        pickAgain() {
            const at = this.chosen?.at;
            if (at) map?.moveTo([at[1], at[0]], { zoom: 15.5, durationMs: 600 });
        },

        leave() {
            const id = this.picked;
            this.picked = null;
            this.follow = false;
            this.$nextTick(() => document.getElementById(`v-${id}`)?.focus());
        },

        // ── La carte ───────────────────────────────────────────────

        opened(opened) {
            map = opened;
            engine = map.maplibre;
            map.setZones(zones.map((zone) => ({ ...zone, opacity: 0.16 })));
            map.on('usermove', () => (this.follow = false));
            this.redraw();
            this.showAll(0);
            if (this.picked) this.pick(this.picked);
        },

        clicked(event) {
            window.dispatchEvent(new CustomEvent('vehicle-clicked', { detail: event.features[0].properties.id }));
        },

        showAll(durationMs = 600) {
            const points = Object.values(this.vehicles).filter(({ at }) => at).map(({ at }) => [at[1], at[0]]);
            this.follow = false;
            if (map && points.length) showPoints(map, points, { padding: 64, durationMs });
        },

        features() {
            return collection(
                Object.values(this.vehicles)
                    .filter(({ at }) => at)
                    .map((one) => vehicleFeature({ ...one, at: drawn.get(one.id)?.at ?? one.at, sign: this.sign(one), picked: one.id === this.picked })),
            );
        },

        /** Chaque véhicule glisse vers sa nouvelle position au lieu de sauter. */
        redraw() {
            const source = engine?.getSource('vehicles');
            if (!source) return;
            const start = performance.now();
            const still = calm() || document.hidden;
            const paths = Object.values(this.vehicles)
                .filter(({ at }) => at)
                .map(({ id, at }) => {
                    const from = drawn.get(id)?.at ?? at;
                    // Au-delà d'environ deux kilomètres, un glissement traverserait la ville.
                    const far = Math.hypot(at[0] - from[0], at[1] - from[1]) > 0.02;
                    return { id, from: still || far ? at : from, to: at };
                });
            cancelAnimationFrame(frame);
            const step = (now) => {
                const part = Math.min(1, Math.max(0, (now - start) / GLIDE));
                for (const { id, from, to } of paths) {
                    drawn.set(id, { at: [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part] });
                }
                engine.getSource('vehicles')?.setData(this.features());
                if (part < 1 && paths.some(({ from, to }) => from[0] !== to[0] || from[1] !== to[1])) frame = requestAnimationFrame(step);
            };
            step(still ? start + GLIDE : start);
        },

        // ── Au plus près ───────────────────────────────────────────

        async nearest(place) {
            this.place = place;
            this.near = null;
            this.nearBusy = true;
            map?.setMarkers([{ id: 'place', point: [place.latitude, place.longitude], label: place.name, color: color('petrol') }]);
            const near = await this.$wire.nearest(place.latitude, place.longitude).catch(() => null);
            this.nearBusy = false;
            this.near = near;
            if (map && near?.length) showPoints(map, [[place.latitude, place.longitude], ...near.slice(0, 3).map(({ id }) => this.vehicles[id].at).map((at) => [at[1], at[0]])], { padding: 72 });
        },

        forget() {
            this.place = this.near = null;
            map?.setMarkers([]);
        },
    };
};
