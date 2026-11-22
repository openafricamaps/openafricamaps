import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

/**
 * Attribue un identifiant à chaque requête.
 *
 * Sans lui, aucun support n'est possible : un développeur qui signale « ça a
 * échoué à 14h32 » ne donne rien d'exploitable. Avec, il transmet un
 * `requestId` et la ligne de journal est retrouvée immédiatement.
 *
 * Un identifiant fourni par le client est conservé, pour permettre la
 * corrélation de bout en bout à travers plusieurs services.
 */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
        ? incoming
        : `req_${randomUUID().replace(/-/g, '')}`;

    (req as Request & { requestId?: string }).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  }
}
