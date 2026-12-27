import { color, withMap } from './map';

/** Un cercle en points, pour le montrer pendant qu'on le règle. */
function ring({ latitude, longitude }, meters) {
    const points = Array.from({ length: 65 }, (_, index) => {
        const turn = (index / 64) * 2 * Math.PI;
        return [
            longitude + (meters * Math.cos(turn)) / (111_320 * Math.cos((latitude * Math.PI) / 180)),
            latitude + (meters * Math.sin(turn)) / 110_574,
        ];
    });
    return { type: 'Polygon', coordinates: [points] };
}

/** Dessine et montre les zones. Les réglages (nom, alertes) sont dans Livewire. */
export default ({ zones }) => {
    let map;
    let stop;

    return {
        zones,
        editing: false,
        way: 'circle',
        center: null,
        radius: 300,
        points: [],
        /** Un contour venu du serveur : quartier ou temps de trajet. */
        shape: null,
        minutes: 10,
        busy: false,
        problem: null,
        mapFailed: false,

        init() {
            stop = withMap(this.$root, {
                onOpen: (opened) => {
                    map = opened;
                    map.on('click', (point) => this.touched(point));
                    this.draw();
                    this.showAll(0);
                },
                onError: () => (this.mapFailed = true),
            });
            this.$wire.$on('zones-changed', ({ zones: next }) => {
                this.zones = next;
                this.cancel();
            });
            this.$wire.$on('zone-editing', ({ zone }) => this.edit(zone));
            this.$watch('radius', () => this.draw());
        },

        destroy() {
            stop?.();
        },

        // ── Le dessin ──────────────────────────────────────────────

        begin(way = 'circle') {
            this.editing = true;
            this.choose(way);
        },

        choose(way) {
            this.way = way;
            this.center = this.shape = this.problem = null;
            this.points = [];
            this.draw();
        },

        edit(zone) {
            this.editing = true;
            this.problem = null;
            this.points = [];
            this.way = zone.shape === 'circle' ? 'circle' : 'kept';
            this.center = zone.center;
            this.radius = zone.radius ?? 300;
            this.shape = zone.shape === 'circle' ? null : zone.rings;
            this.draw();
            this.show(zone.id);
        },

        cancel() {
            this.editing = false;
            this.choose('circle');
        },

        touched({ latitude, longitude }) {
            if (!this.editing) return;
            const point = { latitude, longitude };
            this.problem = null;
            if (this.way === 'polygon') this.points.push(point);
            if (this.way === 'circle' || this.way === 'reach') this.center = point;
            this.draw();
            if (this.way === 'reach') this.reach();
        },

        /** Sans souris : le centre de la carte sert de point. */
        useCenter() {
            const box = map?.visibleBounds();
            if (box) this.touched({ latitude: (box[1] + box[3]) / 2, longitude: (box[0] + box[2]) / 2 });
        },

        undo() {
            this.points.pop();
            this.draw();
        },

        async reach() {
            if (!this.center) return;
            await this.ask(() => this.$wire.reach(this.center.latitude, this.center.longitude, Number(this.minutes)), 'Le temps de trajet ne peut pas être calculé ici.');
        },

        async quarter(place) {
            await this.ask(() => this.$wire.quarter(place.id, place.name), 'Le contour de ce quartier n’est pas disponible.');
        },

        async ask(work, sorry) {
            this.busy = true;
            this.problem = this.shape = null;
            const shape = await work().catch(() => null);
            this.busy = false;
            if (!shape) {
                this.problem = sorry;
                return;
            }
            this.shape = shape;
            this.draw();
            this.fit([shape]);
        },

        get drawing() {
            if (this.way === 'circle') return this.center ? ring(this.center, this.radius) : null;
            if (this.way !== 'polygon') return this.shape;
            if (this.points.length < 3) return null;
            const corners = this.points.map(({ latitude, longitude }) => [longitude, latitude]);
            return { type: 'Polygon', coordinates: [[...corners, corners[0]]] };
        },

        get help() {
            return {
                circle: this.center ? 'Réglez le rayon, ou touchez un autre endroit.' : 'Touchez la carte à l’endroit du centre.',
                polygon: this.points.length < 3 ? `Touchez chaque coin de la zone : ${this.points.length} sur 3 au moins.` : `${this.points.length} coins. Ajoutez-en, ou enregistrez.`,
                quarter: this.shape ? 'Contour trouvé.' : 'Cherchez un quartier ou une localité.',
                reach: this.center ? 'La zone couvre ce qu’on atteint dans ce temps.' : 'Touchez le point de départ sur la carte.',
                kept: 'Le contour reste le même. Pour le changer, redessinez la zone.',
            }[this.way];
        },

        async save() {
            const drawing = this.drawing;
            if (!drawing) {
                this.problem = 'Dessinez d’abord la zone sur la carte.';
                return;
            }
            this.problem = null;
            await this.$wire.save(this.way, this.way === 'circle' ? { ...this.center, radius: Number(this.radius) } : null, this.way === 'circle' ? null : drawing);
        },

        // ── La carte ───────────────────────────────────────────────

        draw() {
            if (!map) return;
            const drawing = this.editing ? this.drawing : null;
            const hidden = this.editing ? this.$wire.zoneId : null;
            map.setZones([
                ...this.zones.filter(({ id }) => id !== hidden).map((zone) => ({ id: zone.id, rings: zone.rings, color: zone.tint, opacity: this.editing ? 0.08 : 0.2 })),
                ...(drawing ? [{ id: 'drawing', rings: drawing, color: color('petrol'), opacity: 0.3 }] : []),
            ]);
            const dots = this.editing && (this.way === 'polygon' ? this.points : ['circle', 'reach'].includes(this.way) && this.center ? [this.center] : []);
            map.setMarkers((dots || []).map((point, index) => ({ id: `dot-${index}`, point, label: '', color: color('petrol'), radius: 6 })));
            map.setLines(this.editing && this.way === 'polygon' && this.points.length === 2 ? [{ id: 'side', points: this.points, color: color('petrol'), width: 3 }] : []);
        },

        fit(shapes, durationMs = 600) {
            const points = shapes.flatMap(({ type, coordinates }) => (type === 'Polygon' ? coordinates.flat() : coordinates.flat(2))).map(([x, y]) => [y, x]);
            if (points.length) map?.fit(points, { padding: 56, durationMs });
        },

        show(id) {
            const zone = this.zones.find((one) => one.id === id);
            if (zone) this.fit([zone.rings]);
        },

        showAll(durationMs) {
            this.fit(this.zones.map(({ rings }) => rings), durationMs);
        },
    };
};
