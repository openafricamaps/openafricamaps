import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { redactUrl } from '../utils/redact-url.util';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let message: string | string[];
    let error: string;
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
        error = exception.message;
      } else if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, unknown>;
        message = (resObj.message as string | string[]) ?? exception.message;
        error = (resObj.error as string) ?? HttpStatus[status];
        // Données structurées d'une erreur métier (ex. VERSION_CONFLICT :
        // versions et champs en conflit) — transmises telles quelles.
        details = resObj.details;
      } else {
        message = exception.message;
        error = HttpStatus[status];
      }
    } else {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      error = 'Internal Server Error';
      message = 'An unexpected error occurred';

      const safeUrl = redactUrl(request.url);
      // Log unexpected errors
      this.logger.error(
        `Unhandled exception on ${request.method} ${safeUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.setHeader('Cache-Control', 'no-store');
    response.status(status).json({
      statusCode: status,
      message,
      error,
      ...(details !== undefined ? { details } : {}),
      path: redactUrl(request.url),
      timestamp: new Date().toISOString(),
    });
  }
}
