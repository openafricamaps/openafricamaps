import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  bigint,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { PlaceFields } from '@/domain/contribution';
import { point } from './point';

const moment = (name: string) => timestamp(name, { withTimezone: true });

// ── Comptes (tables de Better Auth) ─────────────────────────────────────────

export const userRole = pgEnum('user_role', ['member', 'moderator', 'admin']);

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: userRole('role').notNull().default('member'),
  suspendedAt: moment('suspended_at'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: moment('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: moment('created_at').notNull().defaultNow(),
    updatedAt: moment('updated_at').notNull().defaultNow(),
  },
  (t) => [index('session_user_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: moment('access_token_expires_at'),
    refreshTokenExpiresAt: moment('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: moment('created_at').notNull().defaultNow(),
    updatedAt: moment('updated_at').notNull().defaultNow(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: moment('expires_at').notNull(),
  createdAt: moment('created_at').notNull().defaultNow(),
  updatedAt: moment('updated_at').notNull().defaultNow(),
});

/** Essais de connexion, comptés par Better Auth. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/** Contributions envoyées, par personne et par heure. */
export const quota = pgTable(
  'quota',
  {
    key: text('key').notNull(),
    windowStart: moment('window_start').notNull(),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// ── Lieux du guide ──────────────────────────────────────────────────────────

export const placeStatus = pgEnum('place_status', ['published', 'hidden']);

/**
 * Les lieux propres au guide. Avec `oamId`, la ligne remplace un lieu
 * d'OpenAfricaMaps : corrigée si elle est publiée, retirée si elle est cachée.
 */
export const place = pgTable(
  'place',
  {
    id: text('id').primaryKey(),
    oamId: text('oam_id').unique(),
    status: placeStatus('status').notNull().default('published'),
    name: text('name').notNull(),
    category: text('category').notNull(),
    location: point('location').notNull(),
    landmark: text('landmark'),
    street: text('street'),
    phone: text('phone'),
    website: text('website'),
    openingHours: text('opening_hours'),
    localityId: text('locality_id'),
    localityName: text('locality_name'),
    areaName: text('area_name'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: moment('created_at').notNull().defaultNow(),
    updatedAt: moment('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('place_location_idx').using('gist', sql`(${t.location}::geography)`),
    index('place_category_idx').on(t.category, t.status),
    index('place_locality_idx').on(t.localityId),
  ],
);

export const contributionKind = pgEnum('contribution_kind', ['new_place', 'edit', 'report']);
export const contributionStatus = pgEnum('contribution_status', [
  'pending',
  'accepted',
  'rejected',
  'withdrawn',
]);
export const reportReason = pgEnum('report_reason', [
  'closed',
  'wrong_position',
  'duplicate',
  'not_a_place',
  'other',
]);

export const contribution = pgTable(
  'contribution',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: contributionKind('kind').notNull(),
    status: contributionStatus('status').notNull().default('pending'),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Lieu visé : identifiant d'OpenAfricaMaps ou du guide. */
    placeId: text('place_id'),
    placeName: text('place_name').notNull(),
    category: text('category').notNull(),
    location: point('location').notNull(),
    localityName: text('locality_name'),
    /** Ce que la fiche disait au moment de l'envoi. */
    before: jsonb('before').$type<PlaceFields>(),
    after: jsonb('after').$type<PlaceFields>(),
    reason: reportReason('reason'),
    message: text('message'),
    reviewerId: text('reviewer_id').references(() => user.id, { onDelete: 'set null' }),
    reviewNote: text('review_note'),
    reviewedAt: moment('reviewed_at'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('contribution_status_idx').on(t.status, t.createdAt),
    index('contribution_author_idx').on(t.authorId, t.createdAt),
    index('contribution_place_idx').on(t.placeId),
    check(
      'contribution_shape',
      sql`(${t.kind} = 'new_place' and ${t.after} is not null)
        or (${t.kind} = 'edit' and ${t.after} is not null and ${t.before} is not null and ${t.placeId} is not null)
        or (${t.kind} = 'report' and ${t.reason} is not null and ${t.placeId} is not null)`,
    ),
    check(
      'contribution_rejection_has_note',
      // `coalesce` : une contrainte dont le résultat est nul laisserait passer.
      sql`${t.status} <> 'rejected' or length(trim(coalesce(${t.reviewNote}, ''))) > 0`,
    ),
  ],
);

/** Journal des actions d'administration. On y ajoute, on n'y change rien. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull(),
    action: text('action').notNull(),
    subject: text('subject').notNull(),
    subjectId: text('subject_id').notNull(),
    detail: jsonb('detail').$type<Record<string, string>>().notNull().default({}),
    createdAt: moment('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_log_created_idx').on(t.createdAt)],
);

/** L'index du guide : combien de lieux par quartier et par catégorie. */
export const guideIndex = pgTable(
  'guide_index',
  {
    localityId: text('locality_id').notNull(),
    category: text('category').notNull(),
    localityName: text('locality_name').notNull(),
    count: integer('count').notNull(),
    /** Milieu des lieux comptés, pour ouvrir la carte au bon endroit. */
    center: point('center').notNull(),
    updatedAt: moment('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.localityId, t.category] })],
);
