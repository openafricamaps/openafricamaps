import type { Session } from '@contract';

export const ACCESS = 'oam_delivery_access';
export const REFRESH = 'oam_delivery_refresh';
const MONTH = 30 * 24 * 3600;

/** Les deux jetons vivent dans des cookies que le JavaScript de la page ne lit pas. */
export function sessionCookies(session: Session, secure: boolean) {
  const common = { httpOnly: true, sameSite: 'lax', secure, path: '/' } as const;
  // Un peu moins que la durée du jeton : `proxy.ts` le renouvelle avant l'heure.
  const life = Math.max(1, Math.floor((session.accessExpiresAt - Date.now()) / 1000) - 60);
  return [
    { name: ACCESS, value: session.accessToken, maxAge: life, ...common },
    { name: REFRESH, value: session.refreshToken, maxAge: MONTH, ...common },
  ];
}
