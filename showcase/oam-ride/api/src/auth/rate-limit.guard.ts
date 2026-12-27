import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { SignedRequest } from './auth.decorators.js';

/**
 * Compte par personne connectée, sinon par adresse. Pour une connexion, le
 * numéro s'ajoute : essayer mille mots de passe sur un compte est bloqué, sans
 * bloquer tout un quartier derrière la même adresse.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override getTracker(request: SignedRequest): Promise<string> {
    const phone = (request.body as { phone?: unknown } | undefined)?.phone;
    const known = request.user?.id ?? request.ip ?? 'inconnu';
    return Promise.resolve(
      typeof phone === 'string' ? `${known}:${phone.replace(/\D/g, '').slice(-8)}` : known,
    );
  }
}
