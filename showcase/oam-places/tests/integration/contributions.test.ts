import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { auditLog, contribution, place } from '@/db/schema';
import { statistics } from '@/server/admin';
import {
  HOURLY_LIMIT,
  Refused,
  accept,
  contributionsOf,
  proposeEdit,
  proposePlace,
  reject,
  report,
  withdraw,
} from '@/server/contributions';
import { TooMany } from '@/server/quota';
import { directory } from '@/sources/directory';
import { NEW_PLACE, person } from './helpers';
import { OAM_PLACE, oam } from './oam-double';

const CENTER = { latitude: 12.6392, longitude: -8.0028 };

const propose = async (authorId: string, fields = NEW_PLACE, confirmedNotDuplicate = true) => {
  const result = await proposePlace(authorId, { fields, message: null, confirmedNotDuplicate });
  if (result.status !== 'sent') throw new Error('doublon');
  return result.id;
};

describe('ajouter un lieu', () => {
  it('n’entre dans le guide qu’après l’accord, avec son adresse', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    const id = await propose(author.id);
    expect((await directory.list({ near: CENTER, limit: 50, categories: ['mode-habillement'] })).places).toEqual([]);

    const { placeId } = await accept(id, moderator);
    const found = await directory.get(placeId!);
    expect(found).toMatchObject({
      source: 'local',
      name: 'Couture Sira',
      locality: { name: 'Bolibana' },
      street: 'Rue 14',
      landmark: 'à deux portes de la mairie',
    });
    const { places } = await directory.list({ near: CENTER, limit: 50, categories: ['mode-habillement'] });
    expect(places).toHaveLength(1);
    expect(places[0]!.distanceMeters).toBeCloseTo(111, 0);
    expect((await contributionsOf(author.id))[0]).toMatchObject({ status: 'accepted', placeId, reviewerName: 'moderator' });
  });

  it('montre les lieux proches qui se ressemblent avant d’envoyer', async () => {
    const author = await person();
    const fields = { ...NEW_PLACE, name: 'Pharmacie Fleuve', category: 'pharmacie' as const, latitude: 12.6301, longitude: -8 };
    const result = await proposePlace(author.id, { fields, message: null, confirmedNotDuplicate: false });
    expect(result).toMatchObject({ status: 'look_alikes', places: [{ id: 'n1' }] });
    expect(await contributionsOf(author.id)).toHaveLength(0);
    await propose(author.id, fields, true);
    expect(await contributionsOf(author.id)).toHaveLength(1);
  });

  it('refuse un point hors de la ville et un envoi en double', async () => {
    const author = await person();
    await expect(propose(author.id, { ...NEW_PLACE, latitude: 14.5 })).rejects.toThrow(/trop loin/);
    await propose(author.id);
    await expect(propose(author.id)).rejects.toThrow(/déjà proposé/);
  });

  it('accepte la proposition même quand OpenAfricaMaps est en panne', async () => {
    oam.current.state.down = true;
    const [author, moderator] = [await person(), await person('moderator')];
    const { placeId } = await accept(await propose(author.id, NEW_PLACE, false), moderator);
    expect(await directory.get(placeId!)).toMatchObject({ name: 'Couture Sira', locality: null });
  });

  it('limite les envois de chaque personne', async () => {
    const author = await person();
    for (let i = 0; i < HOURLY_LIMIT; i += 1) await propose(author.id, { ...NEW_PLACE, name: `Atelier numéro ${i}` });
    await expect(propose(author.id, { ...NEW_PLACE, name: 'Un de trop' })).rejects.toBeInstanceOf(TooMany);
    await propose((await person()).id);
  });
});

describe('corriger une fiche', () => {
  it('garde l’original, et montre la correction à sa place', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    const sent = await proposeEdit(author.id, { placeId: 'n1', fields: { phone: '+223 20 22 98 12' }, message: 'Vu sur l’enseigne' });
    expect(sent.status).toBe('sent');
    const [row] = await contributionsOf(author.id);
    expect(row!.before).toMatchObject({ phone: null, name: OAM_PLACE.name });
    expect(row!.after).toMatchObject({ phone: '+223 20 22 98 12', name: OAM_PLACE.name });

    await accept(row!.id, moderator);
    expect(await directory.get('n1')).toMatchObject({ id: 'n1', corrected: true, phone: '+223 20 22 98 12' });
    const { places } = await directory.list({ near: OAM_PLACE.position, limit: 50 });
    expect(places.filter((p) => p.id === 'n1')).toHaveLength(1);
    expect(places[0]!.corrected).toBe(true);
  });

  it('refuse une correction vide et une seconde en attente', async () => {
    const author = await person();
    await expect(proposeEdit(author.id, { placeId: 'n1', fields: { name: OAM_PLACE.name }, message: null })).rejects.toThrow(/rien changé/);
    await proposeEdit(author.id, { placeId: 'n1', fields: { name: 'Autre' }, message: null });
    await expect(proposeEdit(author.id, { placeId: 'n1', fields: { name: 'Encore' }, message: null })).rejects.toThrow(/en attente/);
    await expect(proposeEdit(author.id, { placeId: 'n404', fields: { name: 'X' }, message: null })).rejects.toThrow(/plus dans le guide/);
  });
});

describe('signaler', () => {
  it('retire le lieu du guide, et le dit à qui a son adresse', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    await report(author.id, { placeId: 'n1', reason: 'closed', message: null });
    const [row] = await contributionsOf(author.id);
    await accept(row!.id, moderator, { takeDown: true });
    expect(await directory.get('n1')).toBe('hidden');
    expect((await directory.list({ near: OAM_PLACE.position, limit: 50 })).places).toEqual([]);
  });

  it('peut être accepté sans toucher au lieu', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    await report(author.id, { placeId: 'n1', reason: 'other', message: 'Le portail est vert' });
    await accept((await contributionsOf(author.id))[0]!.id, moderator);
    expect(await directory.get('n1')).toMatchObject({ corrected: false });
    expect(await db().select().from(place)).toHaveLength(0);
  });
});

describe('décider', () => {
  it('demande un motif pour refuser, que la personne peut lire', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    const id = await propose(author.id);
    await expect(reject(id, moderator, ' ok ')).rejects.toBeInstanceOf(Refused);
    await reject(id, moderator, 'Le nom ne permet pas de reconnaître le lieu.');
    expect((await contributionsOf(author.id))[0]).toMatchObject({
      status: 'rejected',
      reviewNote: 'Le nom ne permet pas de reconnaître le lieu.',
    });
  });

  it('ne laisse pas deux personnes répondre à la même contribution', async () => {
    const [author, first, second] = [await person(), await person('moderator'), await person('admin')];
    const id = await propose(author.id);
    const answers = await Promise.allSettled([accept(id, first), accept(id, second)]);
    expect(answers.map((a) => a.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await db().select().from(place)).toHaveLength(1);
    expect(await db().select().from(auditLog)).toHaveLength(1);
  });

  it('laisse la personne retirer son envoi, et elle seule', async () => {
    const [author, other, moderator] = [await person(), await person(), await person('moderator')];
    const id = await propose(author.id);
    await expect(withdraw(other.id, id)).rejects.toBeInstanceOf(Refused);
    await withdraw(author.id, id);
    await expect(accept(id, moderator)).rejects.toThrow(/déjà répondu/);
  });

  it('a la base pour dernier rempart : pas de refus sans motif', async () => {
    const author = await person();
    const id = await propose(author.id);
    await expect(db().update(contribution).set({ status: 'rejected' }).where(eq(contribution.id, id))).rejects.toThrow();
  });
});

describe('statistiques', () => {
  it('compte ce qui est dans la base', async () => {
    const [author, moderator] = [await person('member', 'Awa'), await person('moderator')];
    await accept(await propose(author.id), moderator);
    await reject(await propose(author.id, { ...NEW_PLACE, name: 'Garage' }), moderator, 'Trop vague.');
    await report(author.id, { placeId: 'n1', reason: 'closed', message: null });
    const stats = await statistics(90);
    expect(stats).toMatchObject({
      pending: 1, received: 3, accepted: 1, rejected: 1, contributors: 1,
      placesAdded: 1, placesCorrected: 0, placesHidden: 0,
      topContributors: [{ name: 'Awa', sent: 3, accepted: 1 }],
    });
    expect(stats.weeks).toHaveLength(12);
    expect(stats.weeks.at(-1)).toMatchObject({ new_place: 2, edit: 0, report: 1 });
    expect(stats.medianReviewHours).toBeLessThan(0.1);
  });
});
