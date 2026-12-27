import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  type OnGatewayInit,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Identity } from '../auth/auth.decorators.js';
import { TokensService } from '../auth/tokens.service.js';
import { ApiError } from '../common/api-error.js';
import { PositionsService, positionBatch } from '../drivers/positions.service.js';
import { LiveService } from './live.service.js';

/** Un téléphone en envoie une par seconde au plus : le reste est une erreur, ou un abus. */
const MESSAGES_PER_10_S = 40;

interface SocketData {
  user: Identity;
  windowStart: number;
  messages: number;
}
type LiveSocket = Socket<never, never, never, SocketData>;

@WebSocketGateway({ transports: ['websocket', 'polling'], maxHttpBufferSize: 64_000 })
export class LiveGateway implements OnGatewayInit<Server> {
  private readonly logger = new Logger('Temps réel');

  constructor(
    private readonly tokens: TokensService,
    private readonly live: LiveService,
    private readonly positions: PositionsService,
  ) {}

  afterInit(server: Server): void {
    this.live.attach(server);
    // Avant toute connexion : un appareil sans jeton valide n'entre pas.
    server.use((raw, next) => {
      const socket = raw as unknown as LiveSocket;
      const token = (socket.handshake.auth as { token?: unknown }).token;
      if (typeof token !== 'string') return next(new Error('SIGNED_OUT'));
      this.tokens.identify(token).then(
        async ({ expiresAt, ...user }) => {
          socket.data.user = user;
          socket.data.windowStart = Date.now();
          socket.data.messages = 0;
          await socket.join(LiveService.roomsFor(user.id, user.role === 'admin'));
          // Le jeton expiré, l'appareil revient avec un neuf.
          const timer = setTimeout(() => socket.disconnect(true), expiresAt - Date.now());
          socket.on('disconnect', () => clearTimeout(timer));
          next();
        },
        (error: unknown) =>
          next(new Error(error instanceof ApiError ? error.code : 'SIGNED_OUT')),
      );
    });
  }

  @SubscribeMessage('positions')
  async receive(
    @ConnectedSocket() socket: LiveSocket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: true; saved: number } | { ok: false; code: string }> {
    const { user } = socket.data;
    if (user.role !== 'driver') return { ok: false, code: 'FORBIDDEN' };
    if (this.tooFast(socket.data)) return { ok: false, code: 'TOO_MANY_REQUESTS' };
    const batch = positionBatch.safeParse(body);
    if (!batch.success) return { ok: false, code: 'INVALID_INPUT' };
    try {
      return { ok: true, saved: await this.positions.save(user.id, batch.data) };
    } catch (error) {
      if (error instanceof ApiError) return { ok: false, code: error.code };
      this.logger.error(error);
      return { ok: false, code: 'INTERNAL' };
    }
  }

  private tooFast(data: SocketData): boolean {
    if (Date.now() - data.windowStart > 10_000) {
      data.windowStart = Date.now();
      data.messages = 0;
    }
    data.messages += 1;
    return data.messages > MESSAGES_PER_10_S;
  }
}
