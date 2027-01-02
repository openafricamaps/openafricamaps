import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { createRedisClient, watchConnection } from './redis-client.factory';

const message = (err: unknown) => (err as Error | null)?.message;

/** Connexion Redis : ouverte sans bloquer le démarrage, fermée proprement. */
@Injectable()
export class RedisConnection implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RedisService');
  private client: Redis | null = null;
  private isConnected = false;
  private expectClose: () => void = () => undefined;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    try {
      this.client = createRedisClient(this.configService);
      this.expectClose = watchConnection(
        this.client,
        this.logger,
        (up) => (this.isConnected = up),
      );
      // Waits for the first attempt only; `watchConnection` logs a failure and
      // the client keeps trying in the background.
      await this.client.connect().catch(() => undefined);
    } catch (error) {
      this.isConnected = false;
      this.logger.warn(
        `Failed to initialize Redis client: ${message(error)}. Running without Redis cache.`,
      );
    }
  }

  async onModuleDestroy() {
    if (!this.client) return;
    this.expectClose();
    try {
      await this.client.quit();
      this.logger.log('Redis client disconnected gracefully');
    } catch {
      this.client.disconnect();
    }
  }

  /** Client utilisable, ou `null` si Redis est indisponible. */
  connectedClient(): Redis | null {
    return this.client && this.isConnected ? this.client : null;
  }

  async healthCheck(): Promise<boolean> {
    const client = this.connectedClient();
    if (!client) return false;
    try {
      return (await client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }
}
