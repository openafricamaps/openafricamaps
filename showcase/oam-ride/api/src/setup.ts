import type { NestExpressApplication } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import helmet from 'helmet';
import type { ServerOptions } from 'socket.io';
import { config } from './config.js';

/** Mêmes origines pour les requêtes et pour le temps réel. */
class LiveAdapter extends IoAdapter {
  override createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: config().CORS_ORIGINS },
    } as ServerOptions);
  }
}

/** Réglages communs au serveur et aux tests. */
export function setup(app: NestExpressApplication): NestExpressApplication {
  app.set('trust proxy', config().TRUST_PROXY);
  app.use(helmet());
  app.useBodyParser('json', { limit: '64kb' });
  // Sans origine, c'est l'application native : CORS ne concerne que les pages.
  app.enableCors({ origin: config().CORS_ORIGINS, maxAge: 600 });
  app.useWebSocketAdapter(new LiveAdapter(app));
  app.enableShutdownHooks();
  return app;
}
