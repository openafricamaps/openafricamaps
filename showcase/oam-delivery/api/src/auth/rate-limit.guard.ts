import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import type { SignedRequest } from './auth.decorators.js';

/** Le compteur de tout ce qui vient d'une adresse sans être connecté. */
export const BY_ADDRESS = 'address';

/**
 * Compte par personne connectée, sinon par adresse. Pour une connexion, le
 * numéro s'ajoute : essayer mille mots de passe sur un compte est bloqué, sans
 * bloquer tout un quartier derrière la même adresse. Un second compteur, plus
 * large, ne regarde que l'adresse : changer de numéro ne remet pas tout à zéro.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override handleRequest(asked: ThrottlerRequest): Promise<boolean> {
    if (asked.throttler.name !== BY_ADDRESS) return super.handleRequest(asked);
    const { user } = asked.context.switchToHttp().getRequest<SignedRequest>();
    if (user) return Promise.resolve(true);
    return super.handleRequest({ ...asked, getTracker: (request) => super.getTracker(request) });
  }

  protected override async getTracker(request: SignedRequest): Promise<string> {
    if (request.user) return request.user.id;
    const address = await super.getTracker(request);
    const phone = (request.body as { phone?: unknown } | undefined)?.phone;
    return typeof phone === 'string' ? `${address}:${phone.replace(/\D/g, '').slice(-8)}` : address;
  }
}
