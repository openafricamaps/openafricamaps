/** Les mêmes mots que `App\Support\Say`, pour ce qui change en direct. */
const zone = document.querySelector('meta[name="timezone"]')?.content ?? 'UTC';
const hour = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', timeZone: zone });
const hourExact = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: zone });

export const time = (at) => hour.format(at);
export const exactTime = (at) => hourExact.format(at);

export function duration(seconds) {
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return 'moins d’une minute';
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
    return `${Math.floor(minutes / 1440)} j`;
}

export const distance = (meters) =>
    meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toLocaleString('fr', { maximumFractionDigits: meters < 20000 ? 1 : 0 })} km`;
