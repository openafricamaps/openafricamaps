import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Role } from '@contract';
import { ApiError } from '../common/api-error.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { refreshTokens, users } from '../db/schema.js';
import type { Identity } from './auth.decorators.js';

const ACCESS_SECONDS = 15 * 60;
const REFRESH_DAYS = 30;
/**
 * Un jeton déjà échangé reste accepté pendant ce délai : sur un réseau mobile,
 * la réponse se perd souvent, et l'appareil renvoie l'ancien de bonne foi.
 */
const GRACE_SECONDS = 30;

export interface Tokens {
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
}

@Injectable()
export class TokensService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly jwt: JwtService,
  ) {}

  async issue(userId: string, role: Role, family: string = randomUUID()): Promise<Tokens> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.db.insert(refreshTokens).values({
      userId,
      family,
      hash: fingerprint(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_DAYS * 86_400_000),
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: userId, role }, { expiresIn: ACCESS_SECONDS }),
      accessExpiresAt: Date.now() + ACCESS_SECONDS * 1000,
      refreshToken,
    };
  }

  /**
   * Échange un jeton contre un neuf. Un jeton réutilisé après le délai de grâce
   * a sans doute été volé : toute la connexion est fermée.
   */
  async rotate(refreshToken: string): Promise<{ userId: string; tokens: Tokens }> {
    const [found] = await this.db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        family: refreshTokens.family,
        role: users.role,
        suspended: users.suspended,
        dead: sql<boolean>`${refreshTokens.revokedAt} is not null or ${refreshTokens.expiresAt} < now()`,
        reused: sql<boolean>`coalesce(${refreshTokens.rotatedAt} < now() - make_interval(secs => ${GRACE_SECONDS}), false)`,
      })
      .from(refreshTokens)
      .innerJoin(users, eq(users.id, refreshTokens.userId))
      .where(eq(refreshTokens.hash, fingerprint(refreshToken)));
    if (!found || found.dead) throw signedOut();
    if (found.reused || found.suspended) {
      await this.revokeFamily(found.family);
      throw signedOut();
    }
    await this.db
      .update(refreshTokens)
      .set({ rotatedAt: sql`coalesce(${refreshTokens.rotatedAt}, now())` })
      .where(eq(refreshTokens.id, found.id));
    return {
      userId: found.userId,
      tokens: await this.issue(found.userId, found.role, found.family),
    };
  }

  /** Déconnexion : ferme la connexion à laquelle ce jeton appartient. */
  async revoke(refreshToken: string): Promise<void> {
    const [found] = await this.db
      .select({ family: refreshTokens.family })
      .from(refreshTokens)
      .where(eq(refreshTokens.hash, fingerprint(refreshToken)));
    if (found) await this.revokeFamily(found.family);
  }

  async revokeUser(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  /** La personne derrière un jeton court, relue dans la base : une suspension agit tout de suite. */
  async identify(accessToken: string): Promise<Identity & { expiresAt: number }> {
    let claims: { sub: string; exp: number };
    try {
      claims = await this.jwt.verifyAsync(accessToken, { algorithms: ['HS256'] });
    } catch {
      throw new ApiError(401, 'TOKEN_EXPIRED', 'Reconnectez-vous.');
    }
    const [user] = await this.db
      .select({ id: users.id, role: users.role, name: users.name, suspended: users.suspended })
      .from(users)
      .where(eq(users.id, claims.sub));
    if (!user) throw signedOut();
    if (user.suspended) throw new ApiError(403, 'SUSPENDED', 'Ce compte est suspendu.');
    return { id: user.id, role: user.role, name: user.name, expiresAt: claims.exp * 1000 };
  }

  private async revokeFamily(family: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.family, family), isNull(refreshTokens.revokedAt)));
  }
}

function fingerprint(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function signedOut(): ApiError {
  return new ApiError(401, 'SIGNED_OUT', 'Votre session est terminée. Reconnectez-vous.');
}
