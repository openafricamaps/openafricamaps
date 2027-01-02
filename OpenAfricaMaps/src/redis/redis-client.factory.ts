import type { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

/** Options communes : aucune requête ne doit rester bloquée si Redis est absent. */
const REDIS_OPTIONS: RedisOptions = {
  maxRetriesPerRequest: 1,
  enableReadyCheck: true,
  enableOfflineQueue: false, // Critical: Don't hang requests if Redis is offline
  connectTimeout: 2000,
  commandTimeout: 2000,
  lazyConnect: true,
  retryStrategy: reconnectDelay,
};

const MAX_RECONNECT_DELAY_MS = 5000;

/**
 * Never gives up: requests do not wait for Redis, and a client that stopped
 * trying would leave the process without a cache until its next restart.
 */
export function reconnectDelay(attempt: number): number {
  return Math.min(attempt * 500, MAX_RECONNECT_DELAY_MS);
}

/** `REDIS_URL`, sinon `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD`. */
export function createRedisClient(config: ConfigService): Redis {
  const redisUrl = config.get<string>('REDIS_URL') || process.env.REDIS_URL;
  if (redisUrl) return new Redis(redisUrl, REDIS_OPTIONS);

  return new Redis({
    host:
      config.get<string>('REDIS_HOST') || process.env.REDIS_HOST || 'localhost',
    port:
      Number(config.get<number>('REDIS_PORT')) ||
      Number(process.env.REDIS_PORT) ||
      6379,
    password:
      config.get<string>('REDIS_PASSWORD') ||
      process.env.REDIS_PASSWORD ||
      undefined,
    ...REDIS_OPTIONS,
  });
}

/**
 * Reports the connection state through `onState`, and logs it when it changes:
 * a missing Redis is retried forever and must not fill the logs. Call the
 * returned function before closing the client, so it is not logged as an outage.
 */
export function watchConnection(
  client: Pick<Redis, 'on'>,
  logger: Pick<Logger, 'log' | 'warn'>,
  onState: (connected: boolean) => void,
): () => void {
  let closing = false;
  let lastError: string | null = null;
  let reported: string | null = null;
  client.on('ready', () => {
    onState(true);
    lastError = null;
    reported = null;
    logger.log('Redis is ready');
  });
  client.on('error', (err: Error) => {
    lastError = err.message;
  });
  client.on('close', () => {
    onState(false);
    if (closing) return;
    const reason = lastError ?? 'connection closed';
    if (reason === reported) return;
    reported = reason;
    logger.warn(
      `Redis unavailable (${reason}). Running without the cache, reconnecting in the background.`,
    );
  });
  return () => {
    closing = true;
  };
}
