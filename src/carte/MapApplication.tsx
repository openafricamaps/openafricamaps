'use client';

import dynamic from 'next/dynamic';

const load = () => import('./App').then((module) => module.App);

// The map lives in the browser only: it needs the position, the storage and WebGL.
// The same application twice: only the words shown while it loads are written by the server.
export const MapInEnglish = dynamic(load, { ssr: false, loading: () => <p className="starting">Opening the map…</p> });
export const MapInFrench = dynamic(load, { ssr: false, loading: () => <p className="starting">Ouverture de la carte…</p> });
