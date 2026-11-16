import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

export interface ShapedException {
  status: number;
  code: string;
  message: string;
  field?: string;
}

function codeForStatus(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return PublicErrorCode.INVALID_PARAMETER;
    case HttpStatus.UNAUTHORIZED:
      return PublicErrorCode.INVALID_API_KEY;
    case HttpStatus.FORBIDDEN:
      return PublicErrorCode.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return PublicErrorCode.RESOURCE_NOT_FOUND;
    case HttpStatus.TOO_MANY_REQUESTS:
      return PublicErrorCode.RATE_LIMIT_EXCEEDED;
    default:
      return PublicErrorCode.INTERNAL_ERROR;
  }
}

/**
 * Réduit une exception quelconque à sa forme publique (statut, code stable,
 * message, champ fautif). Pose aussi les en-têtes portés par une
 * `PublicApiError` (ex. `Retry-After`) et journalise une erreur inattendue
 * avec son `requestId`, avant que l'appelant ne décide du format de réponse.
 */
export function shapeException(
  exception: unknown,
  req: Request & { requestId?: string },
  res: Response,
  logger: Logger,
  requestId: string,
): ShapedException {
  if (exception instanceof PublicApiError) {
    const body = exception.getResponse() as {
      message?: string;
      field?: string;
    };
    for (const [name, value] of Object.entries(
      exception.errorOptions.headers ?? {},
    )) {
      res.setHeader(name, value);
    }
    return {
      status: exception.getStatus(),
      code: exception.code,
      message: body.message ?? exception.message,
      field: body.field,
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    // Les erreurs de validation de NestJS arrivent sous forme de tableau.
    const message =
      typeof body === 'object' && body !== null
        ? (() => {
            const obj = body as { message?: string | string[] };
            return Array.isArray(obj.message)
              ? obj.message.join(' ')
              : (obj.message ?? exception.message);
          })()
        : String(body);
    return { status, code: codeForStatus(status), message };
  }

  // Une erreur inattendue ne doit JAMAIS fuir de détail interne au client,
  // mais doit être journalisée intégralement avec son requestId.
  logger.error(
    `[${requestId}] ${req.method} ${req.originalUrl} — ${String(exception)}`,
    exception instanceof Error ? exception.stack : undefined,
  );
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: PublicErrorCode.INTERNAL_ERROR,
    message: "Une erreur interne s'est produite.",
  };
}
