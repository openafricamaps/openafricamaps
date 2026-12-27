import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Position, ServerEvents } from '@contract';
import type { Server } from 'socket.io';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { rides } from '../db/schema.js';
import { readRide } from '../rides/ride-view.js';

const ADMINS = 'admins';
const roomOf = (userId: string) => `user:${userId}`;

/**
 * Ce que le serveur annonce, et à qui. Un appareil ne choisit jamais ce qu'il
 * écoute : il est rangé à la connexion, d'après son compte.
 */
@Injectable()
export class LiveService {
  private server: Server<Record<string, never>, ServerEvents> | null = null;

  constructor(@Inject(DB) private readonly db: Database) {}

  attach(server: Server): void {
    this.server = server;
  }

  static roomsFor(userId: string, admin: boolean): string[] {
    return admin ? [roomOf(userId), ADMINS] : [roomOf(userId)];
  }

  get watched(): boolean {
    return (this.server?.sockets.adapter.rooms.get(ADMINS)?.size ?? 0) > 0;
  }

  /** L'état de la course, à ceux qu'elle concerne, chacun avec sa vue. */
  async ride(rideId: string): Promise<void> {
    const [row] = await this.db
      .select({ clientId: rides.clientId, driverId: rides.driverId })
      .from(rides)
      .where(eq(rides.id, rideId));
    if (!row) return;
    const [forClient, forDriver, forAdmin] = await Promise.all([
      readRide(this.db, rideId, 'client'),
      row.driverId ? readRide(this.db, rideId, 'driver') : null,
      this.watched ? readRide(this.db, rideId, 'admin') : null,
    ]);
    if (forClient) this.to(row.clientId, 'ride', forClient);
    if (forDriver) this.to(row.driverId!, 'ride', forDriver);
    if (forAdmin) this.server?.to(ADMINS).emit('ride', forAdmin);
  }

  position(clientId: string, rideId: string, position: Position): void {
    this.to(clientId, 'position', { rideId, position });
  }

  to<E extends keyof ServerEvents>(
    userId: string,
    event: E,
    ...payload: Parameters<ServerEvents[E]>
  ): void {
    this.server?.to(roomOf(userId)).emit(event, ...payload);
  }

  fleet(...payload: Parameters<ServerEvents['fleet']>): void {
    this.server?.to(ADMINS).emit('fleet', ...payload);
  }

  /** Coupe les appareils d'un compte suspendu. */
  disconnect(userId: string): void {
    this.server?.in(roomOf(userId)).disconnectSockets(true);
  }
}
