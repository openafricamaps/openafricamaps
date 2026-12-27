import 'server-only';

function read(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} manque : copiez console/.env.example dans console/.env.`);
  return value.replace(/\/$/, '');
}

export const config = () => ({
  api: read('API_URL'),
  photos: read('API_PUBLIC_URL'),
  maps: { url: read('OAM_PUBLIC_URL'), key: process.env.OAM_PUBLIC_KEY ?? '' },
});

/** L'adresse d'une photo pour le navigateur. */
export const photo = (path: string) => `${config().photos}${path}`;
