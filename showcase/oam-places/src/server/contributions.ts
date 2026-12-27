import 'server-only';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { randomBytes } from 'node:crypto';
import { db, type Transaction } from '@/db/client';
import { auditLog, contribution, place, user } from '@/db/schema';
import {
  changedFields,
  type ContributionKind,
  type ContributionStatus,
  type PlaceFields,
  type ReportReason,
} from '@/domain/contribution';
import { distanceBetween, type Place, type Position } from '@/domain/place';
import { city } from '@/lib/env';
import { directory } from '@/sources/directory';
import { rowToPlace } from '@/sources/local-source';
import { SourceUnavailable } from '@/sources/place-source';
import { publisher } from '@/sources/publisher';
import { addressOf, lookAlikes } from './geo';
import { spend } from './quota';

/** Envois par personne et par heure. */
export const HOURLY_LIMIT = 12;

/** Un refus que la personne peut comprendre et corriger. */
export class Refused extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'Refused';
  }
}

export function fieldsOf(p: Place): PlaceFields {
  return {
    name: p.name,
    category: p.category as PlaceFields['category'],
    latitude: p.position.latitude,
    longitude: p.position.longitude,
    landmark: p.landmark,
    phone: p.phone,
    website: p.website,
    openingHours: p.openingHours,
  };
}

const positionOf = (fields: PlaceFields) => ({
  latitude: fields.latitude,
  longitude: fields.longitude,
});

async function currentPlace(id: string): Promise<Place> {
  const found = await directory.get(id);
  if (!found || found === 'hidden') throw new Refused('Ce lieu n’est plus dans le guide.');
  return found;
}

// ── Proposer ────────────────────────────────────────────────────────────────

export type Submission =
  | { status: 'sent'; id: string }
  | { status: 'look_alikes'; places: Place[] };

export async function proposePlace(
  authorId: string,
  input: { fields: PlaceFields; message: string | null; confirmedNotDuplicate: boolean },
): Promise<Submission> {
  const { fields } = input;
  const position = positionOf(fields);
  refuseOutside(position);
  // OpenAfricaMaps en panne n'empêche pas de proposer : l'adresse sera déduite
  // à l'acceptation, et la modération revoit les lieux proches.
  const address = await safeAddress(fields);

  if (!input.confirmedNotDuplicate) {
    const { places } = await lookAlikes(fields.name, fields.category, position);
    if (places.length > 0) return { status: 'look_alikes', places };
  }
  const [twin] = await db()
    .select({ id: contribution.id })
    .from(contribution)
    .where(
      and(
        eq(contribution.authorId, authorId),
        eq(contribution.kind, 'new_place'),
        eq(contribution.status, 'pending'),
        sql`lower(${contribution.placeName}) = lower(${fields.name})`,
        sql`ST_DWithin(${contribution.location}::geography, ST_SetSRID(ST_MakePoint(${position.longitude}::float8, ${position.latitude}::float8), 4326)::geography, 50)`,
      ),
    );
  if (twin) throw new Refused('Vous avez déjà proposé ce lieu : il attend une réponse.');

  await spend(`contribution:${authorId}`, HOURLY_LIMIT);
  const [row] = await db()
    .insert(contribution)
    .values({
      kind: 'new_place',
      authorId,
      placeName: fields.name,
      category: fields.category,
      location: position,
      localityName: address?.locality?.name ?? null,
      after: fields,
      message: input.message,
    })
    .returning({ id: contribution.id });
  return { status: 'sent', id: row!.id };
}

export async function proposeEdit(
  authorId: string,
  input: { placeId: string; fields: Partial<PlaceFields>; message: string | null },
): Promise<Submission> {
  const current = await currentPlace(input.placeId);
  const before = fieldsOf(current);
  const after = { ...before, ...input.fields };
  if (changedFields(before, after).length === 0) {
    throw new Refused('Vous n’avez rien changé dans la fiche.');
  }
  refuseOutside(positionOf(after));
  await refuseIfPending(authorId, input.placeId, 'edit');
  await spend(`contribution:${authorId}`, HOURLY_LIMIT);
  const [row] = await db()
    .insert(contribution)
    .values({
      kind: 'edit',
      authorId,
      placeId: current.id,
      placeName: current.name,
      category: after.category,
      location: positionOf(after),
      localityName: current.locality?.name ?? null,
      before,
      after,
      message: input.message,
    })
    .returning({ id: contribution.id });
  return { status: 'sent', id: row!.id };
}

export async function report(
  authorId: string,
  input: { placeId: string; reason: ReportReason; message: string | null },
): Promise<Submission> {
  const current = await currentPlace(input.placeId);
  await refuseIfPending(authorId, input.placeId, 'report');
  await spend(`contribution:${authorId}`, HOURLY_LIMIT);
  const [row] = await db()
    .insert(contribution)
    .values({
      kind: 'report',
      authorId,
      placeId: current.id,
      placeName: current.name,
      category: current.category ?? 'services-administration',
      location: current.position,
      localityName: current.locality?.name ?? null,
      before: fieldsOf(current),
      reason: input.reason,
      message: input.message,
    })
    .returning({ id: contribution.id });
  return { status: 'sent', id: row!.id };
}

function refuseOutside(position: Position): void {
  const { center, radiusMeters, name } = city();
  if (distanceBetween(position, center) > radiusMeters * 1.5) {
    throw new Refused(`Ce point est trop loin de ${name} pour ce guide.`, 'latitude');
  }
}

async function refuseIfPending(authorId: string, placeId: string, kind: ContributionKind) {
  const [pending] = await db()
    .select({ id: contribution.id })
    .from(contribution)
    .where(
      and(
        eq(contribution.authorId, authorId),
        eq(contribution.placeId, placeId),
        eq(contribution.kind, kind),
        eq(contribution.status, 'pending'),
      ),
    );
  if (pending) throw new Refused('Vous avez déjà un envoi en attente pour ce lieu.');
}

/** La personne retire son envoi tant que personne n'y a répondu. */
export async function withdraw(authorId: string, id: string): Promise<void> {
  const rows = await db()
    .update(contribution)
    .set({ status: 'withdrawn' })
    .where(
      and(eq(contribution.id, id), eq(contribution.authorId, authorId), eq(contribution.status, 'pending')),
    )
    .returning({ id: contribution.id });
  if (rows.length === 0) throw new Refused('Cet envoi n’est plus en attente.');
}

// ── Lire ────────────────────────────────────────────────────────────────────

const author = alias(user, 'author');
const reviewer = alias(user, 'reviewer');

export type ContributionRow = typeof contribution.$inferSelect & {
  authorName: string;
  reviewerName: string | null;
};

function selectContributions() {
  return db()
    .select({ row: contribution, authorName: author.name, reviewerName: reviewer.name })
    .from(contribution)
    .innerJoin(author, eq(author.id, contribution.authorId))
    .leftJoin(reviewer, eq(reviewer.id, contribution.reviewerId));
}

const flat = (r: { row: typeof contribution.$inferSelect; authorName: string; reviewerName: string | null }) => ({
  ...r.row,
  authorName: r.authorName,
  reviewerName: r.reviewerName,
});

export const PAGE_SIZE = 25;

export async function contributionsOf(authorId: string): Promise<ContributionRow[]> {
  const rows = await selectContributions()
    .where(eq(contribution.authorId, authorId))
    .orderBy(desc(contribution.createdAt))
    .limit(200);
  return rows.map(flat);
}

export async function contributionList(filter: {
  status?: ContributionStatus;
  kind?: ContributionKind;
  page: number;
}): Promise<{ rows: ContributionRow[]; total: number }> {
  const where = and(
    filter.status ? eq(contribution.status, filter.status) : undefined,
    filter.kind ? eq(contribution.kind, filter.kind) : undefined,
  );
  const [rows, [totals]] = await Promise.all([
    selectContributions()
      .where(where)
      // La file se traite dans l'ordre d'arrivée ; l'historique se lit à rebours.
      .orderBy(filter.status === 'pending' ? contribution.createdAt : desc(contribution.createdAt))
      .limit(PAGE_SIZE)
      .offset((filter.page - 1) * PAGE_SIZE),
    db().select({ total: count() }).from(contribution).where(where),
  ]);
  return { rows: rows.map(flat), total: totals?.total ?? 0 };
}

export async function findContribution(id: string): Promise<ContributionRow | null> {
  const [row] = await selectContributions().where(eq(contribution.id, id));
  return row ? flat(row) : null;
}

export async function pendingCount(): Promise<number> {
  const [row] = await db()
    .select({ total: count() })
    .from(contribution)
    .where(eq(contribution.status, 'pending'));
  return row?.total ?? 0;
}

// ── Décider ─────────────────────────────────────────────────────────────────

interface Reviewer {
  id: string;
  name: string;
}

export async function writeAudit(
  tx: Transaction,
  actor: Reviewer,
  entry: { action: string; subject: string; subjectId: string; detail?: Record<string, string> },
): Promise<void> {
  await tx.insert(auditLog).values({ actorId: actor.id, actorName: actor.name, ...entry });
}

/** Prend la contribution en main, pour que deux personnes ne décident pas ensemble. */
async function lockPending(tx: Transaction, id: string) {
  const [row] = await tx.select().from(contribution).where(eq(contribution.id, id)).for('update');
  if (!row) throw new Refused('Cette contribution n’existe pas.');
  if (row.status !== 'pending') throw new Refused('Quelqu’un a déjà répondu à cette contribution.');
  return row;
}

export const newPlaceId = () => `oap-${randomBytes(6).toString('hex')}`;

/**
 * Accepte une contribution et met le guide à jour. `takeDown` ne sert qu'aux
 * signalements : il retire le lieu du guide.
 */
export async function accept(
  id: string,
  reviewer: Reviewer,
  options: { note?: string | null; takeDown?: boolean } = {},
): Promise<{ placeId: string | null }> {
  const pending = await findContribution(id);
  if (!pending) throw new Refused('Cette contribution n’existe pas.');
  const fields = pending.after;

  // Les lectures lentes d'abord : la transaction reste courte.
  const spoken = fields ? await safeAddress(fields) : null;
  const original = pending.placeId ? await safePlace(pending.placeId) : null;

  const changed = await db().transaction(async (tx) => {
    const row = await lockPending(tx, id);
    let changedRow: typeof place.$inferSelect | undefined;

    if (row.kind === 'new_place' && fields) {
      [changedRow] = await tx
        .insert(place)
        .values({
          id: newPlaceId(),
          ...columnsOf(fields),
          localityId: spoken?.locality?.id ?? null,
          localityName: spoken?.locality?.name ?? row.localityName,
          areaName: spoken?.area ?? null,
          street: spoken?.street ?? null,
          createdBy: row.authorId,
          isDemo: row.isDemo,
        })
        .returning();
    } else if (row.kind === 'edit' && fields) {
      changedRow = await savePlace(tx, row.placeId!, original, {
        ...columnsOf(fields),
        ...(spoken && {
          localityId: spoken.locality?.id ?? null,
          localityName: spoken.locality?.name ?? null,
          areaName: spoken.area,
          street: spoken.street,
        }),
        isDemo: row.isDemo,
      });
    } else if (row.kind === 'report' && options.takeDown) {
      changedRow = await savePlace(tx, row.placeId!, original, { status: 'hidden' });
    }

    await tx
      .update(contribution)
      .set({
        status: 'accepted',
        reviewerId: reviewer.id,
        reviewNote: options.note ?? null,
        reviewedAt: new Date(),
        ...(row.kind === 'new_place' && changedRow ? { placeId: changedRow.id } : {}),
      })
      .where(eq(contribution.id, id));
    await writeAudit(tx, reviewer, {
      action: 'contribution.accepted',
      subject: row.placeName,
      subjectId: id,
      detail: {
        type: row.kind,
        ...(options.takeDown ? { effet: 'lieu retiré du guide' } : {}),
        ...(options.note ? { note: options.note } : {}),
      },
    });
    return changedRow;
  });

  if (changed && changed.status === 'published') await publisher().publish(rowToPlace(changed));
  return { placeId: changed ? (changed.oamId ?? changed.id) : null };
}

const columnsOf = (fields: PlaceFields) => ({
  name: fields.name,
  category: fields.category,
  location: positionOf(fields),
  landmark: fields.landmark,
  phone: fields.phone,
  website: fields.website,
  openingHours: fields.openingHours,
});

/** Change la ligne du guide, ou la crée pour un lieu d'OpenAfricaMaps. */
export async function savePlace(
  tx: Transaction,
  publicId: string,
  original: Place | null,
  values: Partial<typeof place.$inferInsert>,
): Promise<typeof place.$inferSelect> {
  const [updated] = await tx
    .update(place)
    .set({ ...values, updatedAt: new Date() })
    .where(sql`${place.id} = ${publicId} or ${place.oamId} = ${publicId}`)
    .returning();
  if (updated) return updated;
  if (!original) {
    throw new Refused('OpenAfricaMaps ne répond pas : la fiche d’origine manque. Réessayez plus tard.');
  }
  const [created] = await tx
    .insert(place)
    .values({
      id: newPlaceId(),
      oamId: original.id,
      name: original.name,
      category: original.category ?? 'services-administration',
      location: original.position,
      landmark: original.landmark,
      street: original.street,
      phone: original.phone,
      website: original.website,
      openingHours: original.openingHours,
      localityId: original.locality?.id ?? null,
      localityName: original.locality?.name ?? null,
      areaName: original.area,
      ...values,
    })
    .returning();
  return created!;
}

export async function reject(id: string, reviewer: Reviewer, note: string): Promise<void> {
  const reason = note.trim();
  if (reason.length < 5) throw new Refused('Expliquez le refus : la personne lira ce motif.', 'note');
  await db().transaction(async (tx) => {
    const row = await lockPending(tx, id);
    await tx
      .update(contribution)
      .set({ status: 'rejected', reviewerId: reviewer.id, reviewNote: reason, reviewedAt: new Date() })
      .where(eq(contribution.id, id));
    await writeAudit(tx, reviewer, {
      action: 'contribution.rejected',
      subject: row.placeName,
      subjectId: id,
      detail: { type: row.kind, motif: reason },
    });
  });
}

async function safeAddress(fields: PlaceFields) {
  try {
    return await addressOf(positionOf(fields));
  } catch (error) {
    // Hors service ou point hors du pays : on garde l'adresse connue.
    console.warn('Adresse non déduite :', (error as Error).message);
    return null;
  }
}

export async function safePlace(id: string): Promise<Place | null> {
  try {
    const found = await directory.get(id);
    return found === 'hidden' ? null : found;
  } catch (error) {
    if (error instanceof SourceUnavailable) return null;
    throw error;
  }
}
