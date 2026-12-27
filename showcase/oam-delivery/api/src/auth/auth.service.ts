import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import type { Me, Session, VehicleKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import { violated, type Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { couriers, users } from '../db/schema.js';
import { TokensService, type Tokens } from './tokens.service.js';

export interface NewAccount {
  name: string;
  phone: string;
  password: string;
}
export interface NewCourier extends NewAccount {
  vehicle: VehicleKind;
  model: string;
  plate: string;
  licence: string;
}

const me = {
  id: users.id,
  role: users.role,
  name: users.name,
  phone: users.phone,
  demo: users.demo,
};

/** Argon2id, avec les réglages conseillés par l'OWASP. */
export const hashPassword = (password: string) =>
  hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });

@Injectable()
export class AuthService {
  /** Vérifié quand le numéro est inconnu, pour que la réponse prenne le même temps. */
  private readonly decoy = hashPassword('aucun compte ne porte ce numéro');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tokens: TokensService,
  ) {}

  async register(account: NewAccount, role: 'client' | 'merchant'): Promise<Session> {
    const passwordHash = await hashPassword(account.password);
    const [user] = await this.db
      .insert(users)
      .values({ role, name: account.name, phone: account.phone, passwordHash })
      .returning(me)
      .catch(explainDuplicate);
    return this.session(user!);
  }

  async registerCourier({ password, name, phone, ...courier }: NewCourier): Promise<Session> {
    const passwordHash = await hashPassword(password);
    const user = await this.db
      .transaction(async (tx) => {
        const [created] = await tx
          .insert(users)
          .values({ role: 'courier', name, phone, passwordHash })
          .returning(me);
        await tx.insert(couriers).values({ userId: created!.id, ...courier });
        return created!;
      })
      .catch(explainDuplicate);
    return this.session(user);
  }

  async login(phone: string, password: string): Promise<Session> {
    const [found] = await this.db
      .select({ ...me, passwordHash: users.passwordHash, suspended: users.suspended })
      .from(users)
      .where(eq(users.phone, phone));
    const good = await verify(found?.passwordHash ?? (await this.decoy), password);
    if (!found || !good) {
      throw new ApiError(401, 'BAD_CREDENTIALS', 'Numéro ou mot de passe incorrect.');
    }
    if (found.suspended) throw new ApiError(403, 'SUSPENDED', 'Ce compte est suspendu.');
    const { id, role, name, demo } = found;
    return this.session({ id, role, name, phone, demo });
  }

  async refresh(refreshToken: string): Promise<Session> {
    const { userId, tokens } = await this.tokens.rotate(refreshToken);
    return this.session(await this.me(userId), tokens);
  }

  async me(userId: string): Promise<Me> {
    const [user] = await this.db.select(me).from(users).where(eq(users.id, userId));
    if (!user) throw ApiError.notFound();
    return user;
  }

  async rename(userId: string, name: string): Promise<Me> {
    const [user] = await this.db.update(users).set({ name }).where(eq(users.id, userId)).returning(me);
    return user!;
  }

  /** Ferme toutes les connexions, puis en ouvre une pour l'appareil qui a changé le mot de passe. */
  async changePassword(userId: string, current: string, next: string): Promise<Session> {
    const [found] = await this.db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId));
    if (!found || !(await verify(found.passwordHash, current))) {
      throw new ApiError(400, 'BAD_PASSWORD', 'Le mot de passe actuel est incorrect.', 'current');
    }
    await this.db
      .update(users)
      .set({ passwordHash: await hashPassword(next) })
      .where(eq(users.id, userId));
    await this.tokens.revokeUser(userId);
    return this.session(await this.me(userId));
  }

  private async session(user: Me, tokens?: Tokens): Promise<Session> {
    return { ...(tokens ?? (await this.tokens.issue(user.id, user.role))), user };
  }
}

function explainDuplicate(error: unknown): never {
  const constraint = violated(error);
  if (constraint?.includes('phone')) {
    throw new ApiError(409, 'PHONE_TAKEN', 'Un compte existe déjà avec ce numéro.', 'phone');
  }
  if (constraint?.includes('plate')) {
    throw new ApiError(409, 'PLATE_TAKEN', 'Cette plaque est déjà enregistrée.', 'plate');
  }
  throw error;
}
