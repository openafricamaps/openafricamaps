import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { and, count, eq, isNull, ne } from 'drizzle-orm';
import { randomInt, timingSafeEqual } from 'node:crypto';
import type { Order, OrderEventType, OrderRow, Page } from '@contract';
import { audit } from '../admin/audit.js';
import type { Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import { carriedLoad, ToursService } from '../couriers/tours.service.js';
import { violated, type Database, type Transaction } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { couriers, offers, orders, quotes, shops, tariffs, users } from '../db/schema.js';
import { ForbiddenAction, isOver, step, type Action, type OrderFacts } from '../domain/order-state.js';
import { LiveService } from '../live/live.service.js';
import { DispatchService } from './dispatch.service.js';
import { record } from './order-events.js';
import { isLive, listOrders, readOrder } from './order-view.js';
import { assertOpen, QuotesService } from './quotes.service.js';

/** Un client n'a pas dix repas en route : au-delà, c'est une erreur ou un abus. */
const MOST_LIVE_ORDERS = 8;
/** Dix mille codes possibles : cinq essais, puis une pause. */
const CODE_TRIES = 5;
const CODE_PAUSE_MINUTES = 5;
/** Ni I ni O, qu'on lit comme des chiffres. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

type OrderRecord = typeof orders.$inferSelect;
type Changes = Partial<typeof orders.$inferInsert>;

export interface OrderDetails {
  quoteId: string;
  recipient: { name: string; phone: string } | null;
  contents: string | null;
  payer: 'sender' | 'recipient';
}

/** Tout ce qui fait avancer une commande passe par `act`, qui la verrouille le temps d'écrire. */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger('Commandes');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly quotes: QuotesService,
    private readonly dispatch: DispatchService,
    private readonly tours: ToursService,
    private readonly live: LiveService,
  ) {}

  /** Commande au prix annoncé. La même demande renvoyée rend la même commande. */
  async create(client: Identity, input: OrderDetails): Promise<Order> {
    const again = await this.orderOf(client.id, input.quoteId);
    if (again) return this.view(again, client);

    const [quote] = await this.db
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, input.quoteId), eq(quotes.clientId, client.id)));
    if (!quote || quote.expiresAt < new Date()) {
      throw ApiError.conflict('QUOTE_EXPIRED', 'Ce prix n’est plus valable. Demandez-le à nouveau.');
    }
    if (quote.shopId) await this.stillSold(quote.shopId, quote);
    else if (!input.contents) {
      throw new ApiError(400, 'INVALID_INPUT', 'Dites ce que contient l’envoi.', 'contents');
    }
    const [running] = await this.db
      .select({ total: count() })
      .from(orders)
      .where(and(eq(orders.clientId, client.id), isLive));
    if (running!.total >= MOST_LIVE_ORDERS) {
      throw ApiError.conflict('TOO_MANY_ORDERS', 'Vous avez déjà beaucoup de commandes en cours.');
    }

    const isShop = quote.kind === 'shop';
    const { id: _id, feeLines: _lines, expiresAt: _expires, createdAt: _created, ...agreed } = quote;
    const values = {
      ...agreed,
      quoteId: quote.id,
      status: isShop ? ('placed' as const) : ('ready' as const),
      search: isShop ? ('idle' as const) : ('searching' as const),
      searchAt: isShop ? null : new Date(),
      readyAt: isShop ? null : new Date(),
      pickupPoint: quote.pickup,
      dropoffPoint: quote.dropoff,
      recipientName: input.recipient?.name,
      recipientPhone: input.recipient?.phone,
      contents: isShop ? null : input.contents,
      // Un repas se paie à la porte.
      payer: isShop ? ('recipient' as const) : input.payer,
      handoverCode: String(randomInt(10_000)).padStart(4, '0'),
      demo: await this.isDemo(client.id),
    };
    const id = await this.insert(values, client.id);
    await this.live.order(id);
    if (!isShop) await this.dispatch.advance(id);
    return this.view(id, client);
  }

  async read(orderId: string, viewer: Identity): Promise<Order> {
    return this.view(orderId, viewer);
  }

  list(client: Identity, page: { cursor?: string; limit: number }): Promise<Page<OrderRow>> {
    return listOrders(this.db, eq(orders.clientId, client.id), page);
  }

  /** Les commandes en cours d'un client, entières : l'accueil les montre toutes. */
  async active(client: Identity): Promise<Order[]> {
    const rows = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.clientId, client.id), isLive))
      .orderBy(orders.createdAt);
    return Promise.all(rows.map(({ id }) => this.view(id, client)));
  }

  // Le client

  async cancel(orderId: string, client: Identity, reason: string | null): Promise<Order> {
    await this.act(orderId, 'cancel', client, 'cancelled', (order) => {
      this.own(order.clientId === client.id);
      // Le plat est déjà sur le feu, ou le colis déjà parti.
      if (order.kind === 'shop' ? order.status !== 'placed' : order.pickedUpAt) {
        throw ApiError.conflict(
          'TOO_LATE',
          order.kind === 'shop'
            ? 'Le commerce prépare déjà la commande. Appelez-le pour l’arrêter.'
            : 'Le livreur a déjà pris l’envoi. Appelez-le.',
        );
      }
      return { reason: reason ?? 'Annulée par le client.', endedAt: new Date(), search: 'idle' };
    });
    return this.view(orderId, client);
  }

  /** Personne n'avait répondu : le client, ou le commerce, relance la recherche. */
  async searchAgain(orderId: string, asker: Identity): Promise<Order> {
    const order = await this.view(orderId, asker);
    if (asker.role === 'courier') throw ApiError.notFound();
    if (order.search === 'none' && !isOver(order.status)) {
      await this.dispatch.forget(orderId);
      await this.db
        .update(orders)
        .set({ search: 'searching', searchAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.search, 'none')));
      await this.live.order(orderId);
      await this.dispatch.advance(orderId);
    }
    return this.view(orderId, asker);
  }

  // Le commerçant

  async accept(orderId: string, merchant: Identity, prepMinutes: number): Promise<Order> {
    await this.asMerchant(orderId, merchant);
    const accepted = await this.act(orderId, 'accept', merchant, 'accepted', () => ({
      prepMinutes,
      acceptedAt: new Date(),
      readyAt: new Date(Date.now() + prepMinutes * 60_000),
      // Le livreur cherche pendant que ça cuit : il arrive quand c'est prêt.
      search: 'searching',
      searchAt: new Date(),
    }));
    if (accepted) await this.dispatch.advance(orderId);
    return this.view(orderId, merchant);
  }

  async refuse(orderId: string, merchant: Identity, reason: string): Promise<Order> {
    await this.asMerchant(orderId, merchant);
    await this.act(orderId, 'refuse', merchant, 'refused', () => ({
      reason,
      endedAt: new Date(),
      search: 'idle',
    }));
    return this.view(orderId, merchant);
  }

  async ready(orderId: string, merchant: Identity): Promise<Order> {
    await this.asMerchant(orderId, merchant);
    await this.act(orderId, 'ready', merchant, 'ready', () => ({ readyAt: new Date() }));
    return this.view(orderId, merchant);
  }

  /** L'argent des produits, remis au commerce par le livreur. */
  async settle(orderId: string, merchant: Identity): Promise<Order> {
    await this.asMerchant(orderId, merchant);
    const [settled] = await this.db
      .update(orders)
      .set({ cashSettledAt: new Date() })
      .where(
        and(eq(orders.id, orderId), eq(orders.status, 'delivered'), isNull(orders.cashSettledAt)),
      )
      .returning({ id: orders.id });
    if (settled) {
      await record(this.db, orderId, 'cash_settled', merchant.id);
      await this.live.order(orderId);
    }
    return this.view(orderId, merchant);
  }

  // Le livreur

  /** Le premier qui accepte la prend. Le verrou décide entre deux doigts rapides. */
  async take(orderId: string, courier: Identity): Promise<void> {
    await this.act(orderId, 'take', courier, 'courier_found', async (order, tx) => {
      const [able] = await tx
        .select({
          courier: couriers,
          tariff: tariffs,
          count: carriedLoad.count,
          weight: carriedLoad.weight,
        })
        .from(couriers)
        .innerJoin(tariffs, eq(tariffs.vehicle, couriers.vehicle))
        .where(eq(couriers.userId, courier.id))
        // Deux acceptations du même livreur ne dépassent pas ensemble sa charge.
        .for('update', { of: couriers });
      if (!able || able.courier.review !== 'approved') throw notReviewed();
      if (!able.courier.online) {
        throw ApiError.conflict('OFFLINE', 'Passez en ligne pour prendre une commande.');
      }
      if (order.vehicle !== 'moto' && order.vehicle !== able.courier.vehicle) {
        throw ApiError.conflict('WRONG_VEHICLE', 'Cette commande demande un autre véhicule.');
      }
      if (
        able.count >= able.tariff.maxOrders ||
        able.weight + order.weightGrams > able.tariff.maxWeightGrams
      ) {
        throw ApiError.conflict('FULL', 'Votre véhicule est plein. Livrez d’abord.');
      }
      await tx
        .insert(offers)
        .values({ orderId, courierId: courier.id, status: 'accepted', expiresAt: new Date() })
        .onConflictDoUpdate({ target: [offers.orderId, offers.courierId], set: { status: 'accepted' } });
      return { courierId: courier.id, courierAt: new Date(), search: 'found' };
    }).catch((error: unknown) => {
      if (!(error instanceof ForbiddenAction)) throw error;
      throw ApiError.conflict('ORDER_TAKEN', 'Un autre livreur vient de la prendre.');
    });
    await this.dispatch.close(orderId);
  }

  async decline(orderId: string, courier: Identity): Promise<void> {
    await this.db
      .insert(offers)
      .values({ orderId, courierId: courier.id, status: 'declined', expiresAt: new Date() })
      .onConflictDoUpdate({
        target: [offers.orderId, offers.courierId],
        set: { status: 'declined' },
        setWhere: ne(offers.status, 'accepted'),
      });
    await this.dispatch.advance(orderId);
  }

  /** Il rend la commande avant de l'avoir prise en main : la recherche recommence. */
  async leave(orderId: string, courier: Identity): Promise<void> {
    await this.act(orderId, 'leave', courier, 'courier_left', async (order, tx) => {
      this.own(order.courierId === courier.id);
      await tx
        .update(offers)
        .set({ status: 'declined' })
        .where(and(eq(offers.orderId, orderId), eq(offers.courierId, courier.id)));
      return {
        courierId: null,
        courierAt: null,
        atPickupAt: null,
        search: 'searching',
        searchAt: new Date(),
      };
    });
    await this.dispatch.advance(orderId);
  }

  /** Arrivé au départ : vaut pour toutes ses commandes du même commerce. */
  async atPickup(orderId: string, courier: Identity): Promise<void> {
    const order = await this.asCourier(orderId, courier);
    const same = order.shopId
      ? await this.db
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.courierId, courier.id),
              eq(orders.shopId, order.shopId),
              isLive,
              isNull(orders.pickedUpAt),
              ne(orders.id, orderId),
            ),
          )
      : [];
    for (const id of [orderId, ...same.map((one) => one.id)]) {
      await this.act(id, 'at_pickup', courier, 'at_pickup', () => ({ atPickupAt: new Date() }));
    }
  }

  async pickUp(orderId: string, courier: Identity): Promise<void> {
    await this.asCourier(orderId, courier);
    await this.act(orderId, 'pick_up', courier, 'picked_up', (order) => ({
      pickedUpAt: new Date(),
      readyAt: order.status === 'ready' ? order.readyAt : new Date(),
    }));
  }

  async atDoor(orderId: string, courier: Identity): Promise<void> {
    await this.asCourier(orderId, courier);
    await this.act(orderId, 'at_door', courier, 'at_door', () => ({ atDoorAt: new Date() }));
  }

  /** La remise, prouvée par le code que le client dit au livreur. */
  async deliver(orderId: string, courier: Identity, code: string): Promise<void> {
    await this.asCourier(orderId, courier);
    const wrong = await this.act(orderId, 'deliver', courier, 'delivered', async (order, tx) => {
      if (order.codeLockedUntil && order.codeLockedUntil > new Date()) throw codeLocked();
      if (timingSafeEqual(Buffer.from(code), Buffer.from(order.handoverCode))) {
        return { endedAt: new Date() };
      }
      const attempts = order.codeAttempts + 1;
      const locked = attempts >= CODE_TRIES;
      await tx
        .update(orders)
        .set({
          codeAttempts: locked ? 0 : attempts,
          codeLockedUntil: locked ? new Date(Date.now() + CODE_PAUSE_MINUTES * 60_000) : null,
        })
        .where(eq(orders.id, orderId));
      return locked ? codeLocked() : badCode(CODE_TRIES - attempts);
    });
    // L'essai manqué est déjà compté : l'erreur ne doit pas l'annuler.
    if (wrong instanceof ApiError) throw wrong;
  }

  /** Personne à la porte, après une vraie attente. */
  async giveBack(orderId: string, courier: Identity, reason: string): Promise<void> {
    await this.asCourier(orderId, courier);
    await this.act(orderId, 'return', courier, 'returned', (order) => {
      const waited = (Date.now() - (order.atDoorAt?.getTime() ?? Date.now())) / 1000;
      const left = Math.ceil((config().NO_SHOW_SECONDS - waited) / 60);
      if (waited < config().NO_SHOW_SECONDS) {
        throw ApiError.conflict('WAIT_MORE', `Attendez encore ${left} min, et appelez le client.`);
      }
      return { reason, endedAt: new Date() };
    });
  }

  // L'administration

  async cancelByAdmin(orderId: string, admin: Identity, reason: string): Promise<Order> {
    await this.act(orderId, 'cancel', admin, 'cancelled', async (order, tx) => {
      await audit(tx, admin.id, 'order.cancelled', order.code, reason);
      return { reason, endedAt: new Date(), search: 'idle' };
    });
    return this.view(orderId, admin);
  }

  /** Le client a bien reçu, mais le code est perdu : l'équipe ferme, et le journal le dit. */
  async closeByAdmin(orderId: string, admin: Identity, reason: string): Promise<Order> {
    await this.act(orderId, 'close', admin, 'delivered', async (order, tx) => {
      await audit(tx, admin.id, 'order.closed', order.code, reason);
      return { reason, endedAt: new Date() };
    });
    return this.view(orderId, admin);
  }

  @Interval(5_000)
  async refuseUnanswered(): Promise<void> {
    try {
      for (const id of await this.dispatch.unanswered()) {
        await this.act(id, 'refuse', null, 'refused', () => ({
          reason: 'Le commerce n’a pas répondu à temps.',
          endedAt: new Date(),
          search: 'idle',
        }));
      }
    } catch (error) {
      this.logger.error(error);
    }
  }

  /**
   * Une étape, sous verrou : lire, vérifier, écrire, puis prévenir. Rend faux si
   * elle était déjà faite, ou l'erreur que `change` a rendue après avoir écrit.
   */
  private async act(
    orderId: string,
    action: Action,
    actor: Identity | null,
    event: OrderEventType,
    change: (
      order: OrderRecord,
      tx: Transaction,
    ) => Changes | ApiError | Promise<Changes | ApiError>,
  ): Promise<boolean | ApiError> {
    const result = await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      if (!order) throw ApiError.notFound('Commande introuvable.');
      const next = step(factsOf(order), action);
      if (!next) return null;
      const changes = await change(order, tx);
      if (changes instanceof ApiError) return changes;
      await tx
        .update(orders)
        .set({ ...changes, status: next.status })
        .where(eq(orders.id, orderId));
      await record(tx, orderId, event, actor?.id);
      return { before: order.courierId, after: 'courierId' in changes ? changes.courierId : order.courierId };
    });
    if (!result) return false;
    if (result instanceof ApiError) return result;

    // La tournée d'abord : la commande annoncée porte ainsi la nouvelle heure d'arrivée.
    const affected = new Set([result.before, result.after].filter((id) => id != null));
    await Promise.all([...affected].map((id) => this.tours.recompute(id)));
    await this.live.order(orderId);
    if (action === 'cancel' || action === 'refuse') await this.dispatch.close(orderId);
    return true;
  }

  private async view(orderId: string, viewer: Identity): Promise<Order> {
    const order = await readOrder(this.db, orderId, viewer);
    if (!order) throw ApiError.notFound('Commande introuvable.');
    return order;
  }

  private own(yes: boolean): void {
    if (!yes) throw ApiError.notFound('Commande introuvable.');
  }

  private async asMerchant(orderId: string, merchant: Identity): Promise<void> {
    const [row] = await this.db
      .select({ id: orders.id })
      .from(orders)
      .innerJoin(shops, eq(shops.id, orders.shopId))
      .where(and(eq(orders.id, orderId), eq(shops.ownerId, merchant.id)));
    this.own(row !== undefined);
  }

  private async asCourier(orderId: string, courier: Identity): Promise<OrderRecord> {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.courierId, courier.id)));
    if (!row) throw ApiError.notFound('Commande introuvable.');
    return row;
  }

  private async orderOf(clientId: string, quoteId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.quoteId, quoteId), eq(orders.clientId, clientId)));
    return row?.id ?? null;
  }

  /** Entre le prix et la commande, le commerce a pu fermer ou vendre sa dernière part. */
  private async stillSold(shopId: string, quote: typeof quotes.$inferSelect): Promise<void> {
    const [shop] = await this.db.select().from(shops).where(eq(shops.id, shopId));
    if (!shop || shop.review !== 'approved') throw ApiError.notFound('Ce commerce n’est plus là.');
    assertOpen(shop);
    const now = await this.quotes.priceItems(shopId, quote.items);
    const total = now.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    if (total !== quote.itemsTotal) {
      throw ApiError.conflict('PRICE_CHANGED', 'Un prix a changé. Vérifiez votre panier.');
    }
  }

  private async isDemo(userId: string): Promise<boolean> {
    const [user] = await this.db.select({ demo: users.demo }).from(users).where(eq(users.id, userId));
    return user!.demo;
  }

  /** Le numéro court est tiré au sort ; s'il est déjà pris, on recommence. */
  private async insert(values: Omit<typeof orders.$inferInsert, 'code'>, clientId: string): Promise<string> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.db.transaction(async (tx) => {
          const [order] = await tx
            .insert(orders)
            .values({ ...values, code: newCode() })
            .returning({ id: orders.id });
          await record(tx, order!.id, 'placed', clientId);
          return order!.id;
        });
      } catch (error) {
        const constraint = violated(error);
        if (constraint === 'orders_quote') {
          return (await this.orderOf(clientId, values.quoteId!))!;
        }
        if (constraint !== 'orders_live_code' || attempt > 20) throw error;
      }
    }
  }
}

/** « K 427 » : une lettre et trois chiffres se disent au téléphone et se lisent de loin. */
export function newCode(): string {
  return `${LETTERS[randomInt(LETTERS.length)]} ${String(randomInt(1000)).padStart(3, '0')}`;
}

const factsOf = (order: OrderRecord): OrderFacts => ({
  status: order.status,
  hasCourier: order.courierId !== null,
  atPickup: order.atPickupAt !== null,
  atDoor: order.atDoorAt !== null,
});

export const notReviewed = () =>
  new ApiError(403, 'NOT_APPROVED', 'Votre dossier est encore en cours de vérification.');

const codeLocked = () =>
  new ApiError(
    429,
    'CODE_LOCKED',
    `Trop d’essais. Réessayez dans ${CODE_PAUSE_MINUTES} minutes, ou appelez l’équipe.`,
    'code',
  );

const badCode = (left: number) =>
  new ApiError(
    422,
    'BAD_CODE',
    `Ce n’est pas le bon code. ${left} ${left > 1 ? 'essais restent' : 'essai reste'}.`,
    'code',
  );
