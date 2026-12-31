import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { shapeException } from './exception-shape';

/**
 * Met en forme les erreurs de l'API publique.
 *
 * Différence essentielle avec AllExceptionsFilter (surface interne) : chaque
 * erreur porte un CODE STABLE et un `requestId`. Le message peut être reformulé
 * ou traduit ; le code, lui, fait partie du contrat et ne change jamais de
 * signification — c'est lui que le client teste.
 *
 * La réduction d'une exception à sa forme publique vit dans
 * `exception-shape.ts`.
 */
@Catch()
export class PublicExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('PublicApi');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req.requestId ?? 'unknown';

    const { status, code, message, field } = shapeException(
      exception,
      req,
      res,
      this.logger,
      requestId,
    );

    if (status >= 500) {
      this.logger.error(`[${requestId}] ${code} — ${message}`);
    }

    // A browser or a CDN must not keep an expired key or a quota for later.
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json({
      error: {
        code,
        message,
        ...(field ? { field } : {}),
        docs: errorDocsUrl(code),
        requestId,
      },
    });
  }
}

/** Where the error codes are documented; overridable for a self-hosted doc site. */
export function errorDocsUrl(code: string): string {
  const base =
    process.env.OAM_ERRORS_DOCS_URL?.trim() ||
    'https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/API.md';
  return `${base}#${code.toLowerCase()}`;
}
