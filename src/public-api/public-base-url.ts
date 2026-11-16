import type { PublicRequest } from './guards/api-key.guard';

/**
 * URL publique de l'API (`…/v1`), déduite de la requête plutôt que
 * configurée : juste derrière un proxy (Render) comme en local, sans variable
 * de plus à tenir à jour — ni à oublier le jour où le domaine change.
 */
export function publicBaseUrl(req: PublicRequest): string {
  const proto = (req.headers['x-forwarded-proto'] as string) ?? 'http';
  const host = req.headers.host ?? 'localhost';
  return `${proto}://${host}/v1`;
}
