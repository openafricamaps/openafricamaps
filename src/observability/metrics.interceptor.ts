import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { finalize, type Observable } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const rawPath = req.originalUrl || req.url || '/';
    if (rawPath === '/metrics' || rawPath.startsWith('/metrics?')) {
      return next.handle();
    }

    const start = process.hrtime.bigint();
    return next.handle().pipe(
      finalize(() => {
        const elapsedSec = Number(process.hrtime.bigint() - start) / 1e9;
        const routePattern =
          (req.route as { path?: string } | undefined)?.path !== undefined
            ? `${req.baseUrl || ''}${(req.route as { path: string }).path}`
            : rawPath;
        this.metrics.recordRequest(
          req.method,
          routePattern,
          res.statusCode || 200,
          elapsedSec,
        );
      }),
    );
  }
}
