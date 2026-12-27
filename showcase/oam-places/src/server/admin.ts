import 'server-only';
import { and, count, desc, eq, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { auditLog, contribution, place, session, user } from '@/db/schema';
import type { Role } from '@/domain/roles';
import { city } from '@/lib/env';
import { PAGE_SIZE, Refused, safePlace, savePlace, writeAudit } from './contributions';

interface Actor {
  id: string;
  name: string;
}

// ── Lieux ───────────────────────────────────────────────────────────────────

export type PlaceFilter = 'added' | 'corrected' | 'hidden';

export async function guidePlaces(filter: { kind?: PlaceFilter; text?: string; page: number }) {
  const where = and(
    filter.kind === 'added' ? and(isNull(place.oamId), eq(place.status, 'published')) : undefined,
    filter.kind === 'corrected' ? and(isNotNull(place.oamId), eq(place.status, 'published')) : undefined,
    filter.kind === 'hidden' ? eq(place.status, 'hidden') : undefined,
    filter.text
      ? sql`strpos(unaccent(lower(${place.name})), unaccent(lower(${filter.text}))) > 0`
      : undefined,
  );
  const [rows, [totals]] = await Promise.all([
    db()
      .select()
      .from(place)
      .where(where)
      .orderBy(desc(place.updatedAt))
      .limit(PAGE_SIZE)
      .offset((filter.page - 1) * PAGE_SIZE),
    db().select({ total: count() }).from(place).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function setPlaceStatus(
  publicId: string,
  status: 'published' | 'hidden',
  actor: Actor,
): Promise<void> {
  const original = await safePlace(publicId);
  await db().transaction(async (tx) => {
    const row = await savePlace(tx, publicId, original, { status });
    await writeAudit(tx, actor, {
      action: status === 'hidden' ? 'place.hidden' : 'place.published',
      subject: row.name,
      subjectId: row.oamId ?? row.id,
    });
  });
}

/** Supprime la correction : le lieu redevient celui d'OpenAfricaMaps. */
export async function dropCorrection(publicId: string, actor: Actor): Promise<void> {
  await db().transaction(async (tx) => {
    const [row] = await tx.delete(place).where(eq(place.oamId, publicId)).returning();
    if (!row) throw new Refused('Ce lieu n’a pas de correction.');
    await writeAudit(tx, actor, {
      action: 'place.correction_dropped',
      subject: row.name,
      subjectId: publicId,
    });
  });
}

// ── Personnes ───────────────────────────────────────────────────────────────

export async function people(filter: { text?: string; page: number }) {
  const pattern = filter.text ? `%${filter.text.replace(/[\\%_]/g, '\\$&')}%` : undefined;
  const where = pattern ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined;
  const sent = db()
    .select({
      authorId: contribution.authorId,
      sent: count().as('sent'),
      accepted: sql<number>`count(*) filter (where ${contribution.status} = 'accepted')::int`.as('accepted'),
    })
    .from(contribution)
    .groupBy(contribution.authorId)
    .as('sent_by');
  const [rows, [totals]] = await Promise.all([
    db()
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        suspendedAt: user.suspendedAt,
        isDemo: user.isDemo,
        createdAt: user.createdAt,
        sent: sent.sent,
        accepted: sent.accepted,
      })
      .from(user)
      .leftJoin(sent, eq(sent.authorId, user.id))
      .where(where)
      .orderBy(desc(user.createdAt), user.id)
      .limit(PAGE_SIZE)
      .offset((filter.page - 1) * PAGE_SIZE),
    db().select({ total: count() }).from(user).where(where),
  ]);
  return {
    rows: rows.map((r) => ({ ...r, sent: r.sent ?? 0, accepted: r.accepted ?? 0 })),
    total: totals?.total ?? 0,
  };
}

const activeAdmins = (tx: Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0]) =>
  tx
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, 'admin'), isNull(user.suspendedAt)))
    .for('update');

export async function changeRole(userId: string, role: Role, actor: Actor): Promise<void> {
  if (userId === actor.id) throw new Refused('Vous ne pouvez pas changer votre propre rôle.');
  await db().transaction(async (tx) => {
    const admins = await activeAdmins(tx);
    if (role !== 'admin' && admins.length === 1 && admins[0]!.id === userId) {
      throw new Refused('Il faut garder au moins un compte d’administration.');
    }
    const [before] = await tx.select().from(user).where(eq(user.id, userId)).for('update');
    if (!before) throw new Refused('Ce compte n’existe pas.');
    if (before.role === role) return;
    await tx.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId));
    await writeAudit(tx, actor, {
      action: 'user.role_changed',
      subject: before.name,
      subjectId: userId,
      detail: { avant: before.role, après: role },
    });
  });
}

export async function setSuspended(userId: string, suspended: boolean, actor: Actor): Promise<void> {
  if (userId === actor.id) throw new Refused('Vous ne pouvez pas suspendre votre propre compte.');
  await db().transaction(async (tx) => {
    const admins = await activeAdmins(tx);
    if (suspended && admins.length === 1 && admins[0]!.id === userId) {
      throw new Refused('Il faut garder au moins un compte d’administration.');
    }
    const [row] = await tx
      .update(user)
      .set({ suspendedAt: suspended ? new Date() : null, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning();
    if (!row) throw new Refused('Ce compte n’existe pas.');
    // Les sessions ouvertes s'arrêtent avec la suspension.
    if (suspended) await tx.delete(session).where(eq(session.userId, userId));
    await writeAudit(tx, actor, {
      action: suspended ? 'user.suspended' : 'user.restored',
      subject: row.name,
      subjectId: userId,
    });
  });
}

// ── Journal ─────────────────────────────────────────────────────────────────

export async function auditEntries(page: number) {
  const [rows, [totals]] = await Promise.all([
    db()
      .select()
      .from(auditLog)
      .orderBy(desc(auditLog.createdAt), auditLog.id)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db().select({ total: count() }).from(auditLog),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

// ── Statistiques ────────────────────────────────────────────────────────────

export interface Statistics {
  pending: number;
  /** Âge de la plus ancienne contribution en attente, en heures. */
  oldestPendingHours: number | null;
  received: number;
  accepted: number;
  rejected: number;
  /** Délai médian de réponse, en heures. */
  medianReviewHours: number | null;
  placesAdded: number;
  placesCorrected: number;
  placesHidden: number;
  contributors: number;
  weeks: Array<{ week: string; new_place: number; edit: number; report: number }>;
  categories: Array<{ category: string; total: number }>;
  localities: Array<{ name: string; total: number }>;
  topContributors: Array<{ name: string; accepted: number; sent: number }>;
}

export const STATISTICS_WEEKS = 12;

export async function statistics(days: number): Promise<Statistics> {
  const { timeZone } = city();
  const since = sql`now() - make_interval(days => ${days})`;
  const inPeriod = sql`${contribution.createdAt} >= ${since}`;
  const hours = (expression: ReturnType<typeof sql>) => sql<number | null>`(extract(epoch from ${expression}) / 3600)::float8`;

  const [[totals], [queue], [places], weeks, categories, localities, top] = await Promise.all([
    db()
      .select({
        received: count(),
        accepted: sql<number>`count(*) filter (where ${contribution.status} = 'accepted')::int`,
        rejected: sql<number>`count(*) filter (where ${contribution.status} = 'rejected')::int`,
        contributors: sql<number>`count(distinct ${contribution.authorId})::int`,
        medianReviewHours: hours(
          sql`percentile_cont(0.5) within group (order by ${contribution.reviewedAt} - ${contribution.createdAt})`,
        ),
      })
      .from(contribution)
      .where(inPeriod),
    db()
      .select({ pending: count(), oldest: hours(sql`now() - min(${contribution.createdAt})`) })
      .from(contribution)
      .where(eq(contribution.status, 'pending')),
    db()
      .select({
        added: sql<number>`count(*) filter (where ${place.oamId} is null and ${place.status} = 'published')::int`,
        corrected: sql<number>`count(*) filter (where ${place.oamId} is not null and ${place.status} = 'published')::int`,
        hidden: sql<number>`count(*) filter (where ${place.status} = 'hidden')::int`,
      })
      .from(place),
    db().execute<{ week: string; new_place: number; edit: number; report: number }>(sql`
      with weeks as (
        select generate_series(
          date_trunc('week', now() at time zone ${timeZone}) - make_interval(weeks => ${STATISTICS_WEEKS - 1}),
          date_trunc('week', now() at time zone ${timeZone}),
          interval '1 week'
        ) as week
      )
      select to_char(weeks.week, 'YYYY-MM-DD') as week,
        count(*) filter (where c.kind = 'new_place')::int as new_place,
        count(*) filter (where c.kind = 'edit')::int as edit,
        count(*) filter (where c.kind = 'report')::int as report
      from weeks
      left join ${contribution} c
        on date_trunc('week', c.created_at at time zone ${timeZone}) = weeks.week
      group by weeks.week
      order by weeks.week`),
    db()
      .select({ category: contribution.category, total: count() })
      .from(contribution)
      .where(inPeriod)
      .groupBy(contribution.category)
      .orderBy(desc(count()), contribution.category)
      .limit(8),
    db()
      .select({ name: sql<string>`${contribution.localityName}`, total: count() })
      .from(contribution)
      .where(and(inPeriod, isNotNull(contribution.localityName)))
      .groupBy(contribution.localityName)
      .orderBy(desc(count()), contribution.localityName)
      .limit(8),
    db()
      .select({
        name: user.name,
        sent: count(),
        accepted: sql<number>`count(*) filter (where ${contribution.status} = 'accepted')::int`,
      })
      .from(contribution)
      .innerJoin(user, eq(user.id, contribution.authorId))
      .where(inPeriod)
      .groupBy(user.id)
      .orderBy(desc(sql`count(*) filter (where ${contribution.status} = 'accepted')`), desc(count()))
      .limit(5),
  ]);

  return {
    pending: queue?.pending ?? 0,
    oldestPendingHours: queue?.oldest ?? null,
    received: totals?.received ?? 0,
    accepted: totals?.accepted ?? 0,
    rejected: totals?.rejected ?? 0,
    contributors: totals?.contributors ?? 0,
    medianReviewHours: totals?.medianReviewHours ?? null,
    placesAdded: places?.added ?? 0,
    placesCorrected: places?.corrected ?? 0,
    placesHidden: places?.hidden ?? 0,
    weeks: weeks.rows,
    categories,
    localities,
    topContributors: top,
  };
}
