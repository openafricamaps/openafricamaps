import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { ApiFailure } from '@contract';
import type { Response } from 'express';
import { ForbiddenTransition } from '../domain/ride-state.js';
import { ApiError } from './api-error.js';

/** Toutes les erreurs sortent sous la même forme, et aucune ne montre l'intérieur du serveur. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreur');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.read(error);
    if (response.headersSent) return;
    response.status(status).json(body);
  }

  private read(error: unknown): { status: number; body: ApiFailure } {
    if (error instanceof ApiError) {
      return { status: error.getStatus(), body: error.getResponse() as ApiFailure };
    }
    if (error instanceof ForbiddenTransition) {
      return {
        status: 409,
        body: { code: 'RIDE_MOVED', message: 'La course a changé entre-temps.' },
      };
    }
    if (error instanceof ThrottlerException) {
      return {
        status: 429,
        body: { code: 'TOO_MANY_REQUESTS', message: 'Trop d’essais. Patientez une minute.' },
      };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      return {
        status,
        body: {
          code: status === 404 ? 'NOT_FOUND' : `HTTP_${status}`,
          message: status === 404 ? 'Introuvable.' : 'Requête refusée.',
        },
      };
    }
    this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    return {
      status: 500,
      body: { code: 'INTERNAL', message: 'Le serveur a rencontré un problème.' },
    };
  }
}
