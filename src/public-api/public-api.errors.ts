import { HttpException, HttpStatus } from '@nestjs/common';
import {
  PublicErrorCode,
  type PublicErrorCodeValue,
} from './public-error-code';

export {
  PublicErrorCode,
  type PublicErrorCodeValue,
} from './public-error-code';

export interface PublicErrorOptions {
  /** Paramètre fautif, quand l'erreur en désigne un. */
  field?: string;
  /** En-têtes à joindre (Retry-After sur un 429, par exemple). */
  headers?: Record<string, string>;
}

/**
 * Erreur de l'API publique. Le filtre d'exceptions la met en forme selon
 * l'enveloppe documentée (voir public-exception.filter.ts). Les codes eux-
 * mêmes vivent dans public-error-code.ts.
 */
export class PublicApiError extends HttpException {
  constructor(
    readonly code: PublicErrorCodeValue,
    message: string,
    status: HttpStatus,
    readonly errorOptions: PublicErrorOptions = {},
  ) {
    super({ code, message, field: errorOptions.field }, status);
  }

  static badRequest(
    code: PublicErrorCodeValue,
    message: string,
    field?: string,
  ) {
    return new PublicApiError(code, message, HttpStatus.BAD_REQUEST, { field });
  }

  static unauthorized(code: PublicErrorCodeValue, message: string) {
    return new PublicApiError(code, message, HttpStatus.UNAUTHORIZED);
  }

  static forbidden(code: PublicErrorCodeValue, message: string) {
    return new PublicApiError(code, message, HttpStatus.FORBIDDEN);
  }

  static notFound(message = "La ressource demandée n'existe pas.") {
    return new PublicApiError(
      PublicErrorCode.RESOURCE_NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
    );
  }

  static unprocessable(code: PublicErrorCodeValue, message: string) {
    return new PublicApiError(code, message, HttpStatus.UNPROCESSABLE_ENTITY);
  }

  static tooManyRequests(
    code: PublicErrorCodeValue,
    message: string,
    retryAfterSeconds: number,
  ) {
    return new PublicApiError(code, message, HttpStatus.TOO_MANY_REQUESTS, {
      headers: { 'Retry-After': String(Math.max(1, retryAfterSeconds)) },
    });
  }

  static unavailable(code: PublicErrorCodeValue, message: string) {
    return new PublicApiError(code, message, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
