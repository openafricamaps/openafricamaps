import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import * as schema from '@/db/schema';
import { env } from '@/lib/env';

const MIN_PASSWORD = 10;

function create() {
  return betterAuth({
    appName: 'OAM-Places',
    baseURL: env().APP_URL,
    secret: env().BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    user: {
      additionalFields: {
        // `input: false` : ces champs ne se choisissent pas à l'inscription.
        role: { type: ['member', 'moderator', 'admin'], required: false, defaultValue: 'member', input: false },
        suspendedAt: { type: 'date', required: false, input: false },
        isDemo: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: 30 * 24 * 3600,
      updateAge: 24 * 3600,
    },
    rateLimit: {
      enabled: process.env.NODE_ENV === 'production' && process.env.E2E !== '1',
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/email': { window: 60, max: 6 },
        '/sign-up/email': { window: 3600, max: 10 },
      },
    },
    advanced: {
      cookiePrefix: 'oam-places',
      useSecureCookies: env().APP_URL.startsWith('https://'),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [owner] = await db()
              .select({ suspendedAt: schema.user.suspendedAt })
              .from(schema.user)
              .where(eq(schema.user.id, session.userId));
            if (owner?.suspendedAt) {
              throw new APIError('FORBIDDEN', { code: 'ACCOUNT_SUSPENDED', message: 'Ce compte est suspendu.' });
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email' && String(ctx.body?.name ?? '').trim().length < 2) {
          throw new APIError('BAD_REQUEST', { code: 'NAME_TOO_SHORT', message: 'Donnez votre nom.' });
        }
      }),
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof create> | undefined;

export function auth() {
  instance ??= create();
  return instance;
}
