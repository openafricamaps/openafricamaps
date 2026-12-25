'use client';

import dynamic from 'next/dynamic';

/** The map lives in the browser only: it needs the position, the storage and WebGL. */
export const MapApplication = dynamic(() => import('./App').then((module) => module.App), {
  ssr: false,
  loading: () => <p className="starting">Ouverture de la carte…</p>,
});
