import history from './fleet/history';
import live from './fleet/live';
import { themeMaps } from './fleet/map';
import picker from './fleet/picker';
import zones from './fleet/zones';

// La carte lit son thème en s'ouvrant : on le règle avant, pour ne pas la voir changer.
themeMaps();
document.addEventListener('livewire:navigated', () => {
    themeMaps();
    window.OamMaps?.refresh();
});

document.addEventListener('alpine:init', () => {
    const { Alpine } = window;
    Alpine.store('open', { alerts: Number(document.querySelector('meta[name="open-alerts"]')?.content ?? 0) });
    Alpine.data('live', live);
    Alpine.data('history', history);
    Alpine.data('zones', zones);
    Alpine.data('picker', picker);
});
