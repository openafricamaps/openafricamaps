/** Le jeton du serveur. Il vit soixante jours sans usage ; le cookie le suit. */
export const SESSION = 'estate_session';

export const sessionCookie = (token: string) => ({
  name: SESSION,
  value: token,
  httpOnly: true,
  secure: process.env.COOKIE_SECURE !== 'false',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: 60 * 24 * 3600,
});
