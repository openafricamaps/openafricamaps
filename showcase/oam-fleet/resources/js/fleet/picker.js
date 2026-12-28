/** Une recherche de lieu avec ses suggestions : flèches, Entrée et Échap. Envoie `place-picked`. */
export default ({ ask = 'suggest' } = {}) => {
    let timer;
    let turn = 0;
    return {
        words: '',
        found: [],
        active: -1,
        open: false,
        busy: false,
        failed: false,

        search() {
            clearTimeout(timer);
            this.failed = false;
            const words = this.words.trim();
            if (!words) return this.clear();
            if (words.length < 3) {
                this.open = this.busy = false;
                return;
            }
            this.busy = true;
            timer = setTimeout(async () => {
                const mine = ++turn;
                const found = await this.$wire[ask](words).catch(() => null);
                // Une réponse lente ne remplace pas une plus récente.
                if (mine !== turn) return;
                this.busy = false;
                this.failed = found === null;
                this.found = found ?? [];
                this.active = -1;
                this.open = true;
            }, 300);
        },

        move(step) {
            if (!this.open || !this.found.length) return;
            this.active = (this.active + step + this.found.length) % this.found.length;
        },

        choose(index = Math.max(this.active, 0)) {
            const place = this.found[index];
            if (!place) return;
            this.words = place.name;
            this.open = false;
            this.$dispatch('place-picked', place);
        },

        clear() {
            turn++;
            this.words = '';
            this.found = [];
            this.open = this.busy = false;
            this.$dispatch('place-cleared');
        },
    };
};
