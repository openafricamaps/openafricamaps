import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

let echo;

/** Une seule connexion, gardée d'une page à l'autre. */
function connection() {
    if (echo) return echo;
    const { key, host, port, secure } = JSON.parse(document.querySelector('meta[name="live"]').content);
    window.Pusher = Pusher;
    echo = new Echo({
        broadcaster: 'reverb',
        key,
        wsHost: host,
        wsPort: port,
        wssPort: port,
        forceTLS: secure,
        enabledTransports: ['ws', 'wss'],
        csrfToken: document.querySelector('meta[name="csrf-token"]').content,
    });
    return echo;
}

/**
 * Écoute le direct d'une organisation. `onLink` reçoit « connected » ou
 * « lost ». Rend de quoi se désabonner.
 */
export function listen(organization, { onVehicle, onAlert, onLink }) {
    const { connector } = connection();
    const name = `organizations.${organization}`;
    const socket = connector.pusher.connection;
    const tell = () => onLink(socket.state === 'connected' ? 'connected' : socket.state === 'connecting' ? 'connecting' : 'lost');
    echo.private(name).listen('.vehicle.moved', onVehicle).listen('.alert.raised', onAlert).error(() => onLink('lost'));
    socket.bind('state_change', tell);
    tell();
    return () => {
        socket.unbind('state_change', tell);
        echo.leave(name);
    };
}
