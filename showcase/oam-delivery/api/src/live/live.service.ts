import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Role, ServerEvents } from '@contract';
import type { Server } from 'socket.io';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { orders, shops } from '../db/schema.js';
import { readOrder } from '../orders/order-view.js';

const ADMINS = 'admins';
const COURIERS = 'couriers';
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

  static roomsFor(userId: string, role: Role): string[] {
    const rooms = [roomOf(userId)];
    if (role === 'admin') rooms.push(ADMINS);
    if (role === 'courier') rooms.push(COURIERS);
    return rooms;
  }

  /** L'état d'une commande, à ceux qu'elle concerne, chacun avec sa vue. */
  async order(orderId: string): Promise<void> {
    const [row] = await this.db
      .select({ client: orders.clientId, courier: orders.courierId, merchant: shops.ownerId })
      .from(orders)
      .leftJoin(shops, eq(shops.id, orders.shopId))
      .where(eq(orders.id, orderId));
    if (!row) return;
    await Promise.all(
      (['client', 'merchant', 'courier'] as const).map(async (role) => {
        const id = row[role];
        if (!id || !this.listens(roomOf(id))) return;
        const order = await readOrder(this.db, orderId, { id, role });
        if (order) this.to(id, 'order', order);
      }),
    );
    if (this.listens(ADMINS)) {
      const order = await readOrder(this.db, orderId, { id: '', role: 'admin' });
      if (order) this.server?.to(ADMINS).emit('order', order);
    }
  }

  to<E extends keyof ServerEvents>(
    userId: string,
    event: E,
    ...payload: Parameters<ServerEvents[E]>
  ): void {
    this.server?.to(roomOf(userId)).emit(event, ...payload);
  }

  offerClosed(orderId: string): void {
    this.server?.to(COURIERS).emit('offer_closed', { orderId });
  }

  fleet(...payload: Parameters<ServerEvents['fleet']>): void {
    this.server?.to(ADMINS).emit('fleet', ...payload);
  }

  /** Coupe les appareils d'un compte suspendu. */
  disconnect(userId: string): void {
    this.server?.in(roomOf(userId)).disconnectSockets(true);
  }

  /** Personne n'écoute : inutile de lire la base. */
  private listens(room: string): boolean {
    return (this.server?.sockets.adapter.rooms.get(room)?.size ?? 0) > 0;
  }
}
