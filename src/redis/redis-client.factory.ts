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
  retryStrategy(times: number) {
    if (times > 3) return null; // Stop retrying quickly if Redis is unavailable
    return Math.min(times * 500, 2000);
  },
};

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

/** Journalise l'état de connexion et le reporte via `onState`. */
export function watchConnection(
  client: Redis,
  logger: Logger,
  onState: (connected: boolean) => void,
): void {
  client.on('connect', () => {
    onState(true);
    logger.log('Redis connected successfully');
  });
  client.on('ready', () => {
    onState(true);
    logger.log('Redis client is ready');
  });
  client.on('error', (err: Error) => {
    onState(false);
    logger.warn(`Redis connection warning/error: ${err.message}`);
  });
  client.on('close', () => {
    onState(false);
    logger.warn('Redis connection closed');
  });
  client.on('reconnecting', () => logger.log('Redis reconnecting...'));
}
