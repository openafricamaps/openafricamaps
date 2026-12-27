import { HttpException } from '@nestjs/common';

/** Une erreur que l'application sait lire : un code stable et une phrase à montrer. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly field?: string,
  ) {
    super({ code, message, ...(field ? { field } : {}) }, status);
  }

  static notFound(what = 'Introuvable.'): ApiError {
    return new ApiError(404, 'NOT_FOUND', what);
  }

  static conflict(code: string, message: string): ApiError {
    return new ApiError(409, code, message);
  }

  static mapsDown(): ApiError {
    return new ApiError(
      503,
      'MAPS_UNAVAILABLE',
      'Le service de cartes ne répond pas. Réessayez dans un instant.',
    );
  }
}
