import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@contract';
import { ApiError } from '../common/api-error.js';
import { PUBLIC, ROLES, type SignedRequest } from './auth.decorators.js';
import { TokensService } from './tokens.service.js';

/** Posé sur toute l'API : une route est fermée tant qu'elle ne dit pas le contraire. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokensService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Les messages WebSocket sont vérifiés à la connexion, par LiveGateway.
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<SignedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, 'SIGNED_OUT', 'Connectez-vous pour continuer.');
    }
    const { id, role, name } = await this.tokens.identify(token);
    request.user = { id, role, name };

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles && !roles.includes(role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Votre compte n’a pas accès à cette page.');
    }
    return true;
  }
}
