/**
 * Données de démonstration : quatre comptes et quelques contributions fictives,
 * toutes marquées « Démo » dans l'interface. Les lieux affichés viennent du vrai
 * service OpenAfricaMaps.
 *
 *   pnpm db:seed           remplace les données de démonstration
 *   pnpm db:seed --remove  les retire
 *
 * Le script ne touche qu'aux lignes `is_demo`.
 */
import { eq, inArray, sql } from 'drizzle-orm';
import { db } from '../src/db/client';
import { auditLog, contribution, place, quota, session, user } from '../src/db/schema';
import type { PlaceFields } from '../src/domain/contribution';
import type { Place, Position } from '../src/domain/place';
import type { Role } from '../src/domain/roles';
import { city, env } from '../src/lib/env';
import { auth } from '../src/server/auth';
import { accept, proposeEdit, proposePlace, reject, report, type Submission } from '../src/server/contributions';
import { rebuildGuideIndex } from '../src/server/guide-index';
import { directory } from '../src/sources/directory';

const PEOPLE = [
  { key: 'awa', name: 'Awa Traoré', email: 'awa@demo.test', role: 'member' },
  { key: 'moussa', name: 'Moussa Keïta', email: 'moussa@demo.test', role: 'member' },
  { key: 'fatoumata', name: 'Fatoumata Diarra', email: 'moderation@demo.test', role: 'moderator' },
  { key: 'ibrahim', name: 'Ibrahim Coulibaly', email: 'administration@demo.test', role: 'admin' },
] as const satisfies readonly { key: string; name: string; email: string; role: Role }[];

type Person = { id: string; name: string };

const DAY = 24 * 3600_000;

async function removeDemo() {
  const people = db().select({ id: user.id }).from(user).where(eq(user.isDemo, true));
  await db().delete(auditLog).where(inArray(auditLog.actorId, people));
  await db().delete(place).where(eq(place.isDemo, true));
  await db().delete(contribution).where(eq(contribution.isDemo, true));
  await db().delete(user).where(eq(user.isDemo, true));
}

async function createPeople(password: string): Promise<Record<(typeof PEOPLE)[number]['key'], Person>> {
  const made: Record<string, Person> = {};
  for (const person of PEOPLE) {
    const { user: account } = await auth().api.signUpEmail({
      body: { name: person.name, email: person.email, password },
    });
    await db()
      .update(user)
      .set({ role: person.role, isDemo: true, createdAt: new Date(Date.now() - 80 * DAY) })
      .where(eq(user.id, account.id));
    await db().delete(session).where(eq(session.userId, account.id));
    made[person.key] = { id: account.id, name: person.name };
  }
  return made as Record<(typeof PEOPLE)[number]['key'], Person>;
}

/** Date un envoi dans le passé, pour que les statistiques aient une histoire. */
async function dateBack(id: string, sentDaysAgo: number, answeredAfterHours?: number) {
  const createdAt = new Date(Date.now() - sentDaysAgo * DAY);
  const reviewedAt = answeredAfterHours === undefined ? null : new Date(createdAt.getTime() + answeredAfterHours * 3600_000);
  const [row] = await db()
    .update(contribution)
    .set({ isDemo: true, createdAt, reviewedAt })
    .where(eq(contribution.id, id))
    .returning();
  if (reviewedAt) {
    await db().update(auditLog).set({ createdAt: reviewedAt }).where(eq(auditLog.subjectId, id));
    if (row?.placeId) {
      await db()
        .update(place)
        .set({ isDemo: true, updatedAt: reviewedAt })
        .where(sql`${place.id} = ${row.placeId} or ${place.oamId} = ${row.placeId}`);
    }
  }
}

const sentId = (submission: Submission): string => {
  if (submission.status !== 'sent') throw new Error('Un lieu de démonstration ressemble à un lieu existant.');
  return submission.id;
};

/** Un point à quelques mètres d'un vrai lieu, donc sur la terre ferme. */
const beside = (p: Position, north: number, east: number): Position => ({
  latitude: p.latitude + north / 111_320,
  longitude: p.longitude + east / (111_320 * Math.cos((p.latitude * Math.PI) / 180)),
});

const newPlace = (at: Position, fields: Pick<PlaceFields, 'name' | 'category'> & Partial<PlaceFields>): PlaceFields => ({
  landmark: null,
  phone: null,
  website: null,
  openingHours: null,
  ...at,
  ...fields,
});

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Pas de comptes de démonstration en production.');
  }
  await removeDemo();
  if (process.argv.includes('--remove')) {
    console.log('Données de démonstration retirées.');
    return;
  }
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error('Donnez DEMO_PASSWORD (10 caractères au moins) dans .env.');
  }

  const index = await rebuildGuideIndex();
  console.log(`Index du guide : ${index.places} lieux, ${index.localities} quartiers.`);

  const { center } = city();
  const pick = async (category: string, count: number): Promise<Place[]> => {
    const { places } = await directory.list({ near: center, radiusMeters: 6000, categories: [category], limit: 40 });
    // Une fiche sans repère ni horaires : c'est elle qu'un habitant compléterait.
    return places.filter((p) => p.source === 'oam' && !p.openingHours && p.locality).slice(0, count);
  };
  const [pharmacies, restaurants, stations, shops] = await Promise.all([
    pick('pharmacie', 8),
    pick('restaurant-alimentation', 8),
    pick('station-service', 6),
    pick('boutique-kiosque', 6),
  ]);
  if (pharmacies.length < 8 || restaurants.length < 8 || stations.length < 6 || shops.length < 6) {
    throw new Error(`Trop peu de lieux autour de ${city().name} dans OpenAfricaMaps pour la démonstration.`);
  }

  const { awa, moussa, fatoumata, ibrahim } = await createPeople(password);
  const add = async (author: Person, fields: PlaceFields, message: string | null = null) =>
    sentId(await proposePlace(author.id, { fields, message, confirmedNotDuplicate: true }));
  const edit = async (author: Person, target: Place, change: Partial<PlaceFields>, message: string | null = null) =>
    sentId(await proposeEdit(author.id, { placeId: target.id, fields: change, message }));

  // Répondues, sur les dix dernières semaines.
  const answered: Array<[() => Promise<string>, number, number, (id: string) => Promise<unknown>]> = [
    [
      () => add(awa, newPlace(beside(restaurants[0]!.position, 45, 30), {
        name: 'Couture Sira', category: 'mode-habillement', landmark: `à deux portes de ${restaurants[0]!.name}`, openingHours: 'Mo-Sa 08:30-19:00',
      })),
      68, 20, (id) => accept(id, fatoumata),
    ],
    [
      () => edit(moussa, pharmacies[0]!, { openingHours: 'Mo-Sa 08:00-22:00; Su 09:00-13:00' }, 'Horaires lus sur la porte.'),
      61, 5, (id) => accept(id, fatoumata, { note: 'Merci, c’est précis.' }),
    ],
    [
      () => add(moussa, newPlace(beside(shops[0]!.position, -60, 20), {
        name: 'Quincaillerie du Virage', category: 'boutique-kiosque', landmark: 'à l’angle, sous le grand caïlcédrat',
      })),
      54, 31, (id) => accept(id, ibrahim),
    ],
    [
      () => edit(awa, restaurants[1]!, { landmark: 'en face de la boutique bleue' }),
      47, 9, (id) => accept(id, fatoumata),
    ],
    [
      () => add(awa, newPlace(beside(stations[0]!.position, 30, 40), { name: 'Garage', category: 'garage-reparation' })),
      40, 14, (id) => reject(id, fatoumata, 'Le nom ne permet pas de reconnaître le lieu. Donnez celui de l’enseigne.'),
    ],
    [
      () => edit(moussa, restaurants[2]!, { openingHours: 'Mo-Su 11:00-23:00' }),
      33, 3, (id) => accept(id, fatoumata),
    ],
    [
      () => add(moussa, newPlace(beside(pharmacies[1]!.position, 55, -35), {
        name: 'Salon Kadi', category: 'coiffure-beaute', landmark: `derrière ${pharmacies[1]!.name}`, openingHours: 'Tu-Su 09:00-20:00',
      })),
      25, 26, (id) => accept(id, ibrahim),
    ],
    [
      async () => sentId(await report(awa.id, { placeId: shops[1]!.id, reason: 'wrong_position', message: null })),
      18, 48, (id) => reject(id, fatoumata, 'Le signalement n’est pas assez précis pour agir. Placez le bon point avec « Corriger ».'),
    ],
    [
      () => edit(awa, stations[1]!, { landmark: 'au grand carrefour, côté gauche en venant du pont' }),
      12, 7, (id) => accept(id, fatoumata),
    ],
  ];
  for (const [send, sentDaysAgo, answerHours, answer] of answered) {
    const id = await send();
    await answer(id);
    await dateBack(id, sentDaysAgo, answerHours);
  }

  // En attente : de quoi essayer la modération, un cas de chaque genre.
  await dateBack(
    await add(
      awa,
      newPlace(beside(restaurants[3]!.position, 38, -28), {
        name: 'Maquis Chez Tanti', category: 'restaurant-alimentation', landmark: `à côté de ${restaurants[3]!.name}`, openingHours: 'Mo-Su 11:00-15:00,18:00-24:00',
      }),
      'J’y mange chaque semaine.',
    ),
    3.2,
  );
  const moved = pharmacies[2]!;
  await dateBack(
    await edit(
      moussa,
      moved,
      { ...beside(moved.position, 42, 25), landmark: 'au bord du goudron, après le feu', openingHours: 'Mo-Sa 08:00-21:00' },
      'Le point était de l’autre côté de la rue.',
    ),
    1.6,
  );
  await dateBack(
    sentId(await report(moussa.id, { placeId: shops[2]!.id, reason: 'closed', message: 'Rideau fermé depuis des mois, enseigne enlevée.' })),
    0.9,
  );
  await dateBack(await edit(awa, stations[2]!, { openingHours: '24/7' }), 0.2);

  await db().delete(quota).where(inArray(quota.key, [awa, moussa].map((p) => `contribution:${p.id}`)));
  const [totals] = await db()
    .select({ total: sql<number>`count(*)::int` })
    .from(contribution)
    .where(eq(contribution.isDemo, true));
  console.log(`${PEOPLE.length} comptes et ${totals?.total} contributions de démonstration.`);
  for (const person of PEOPLE) console.log(`  ${person.role.padEnd(9)} ${person.email}`);
  console.log(`Mot de passe : DEMO_PASSWORD dans .env. Adresse : ${env().APP_URL}/connexion`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
