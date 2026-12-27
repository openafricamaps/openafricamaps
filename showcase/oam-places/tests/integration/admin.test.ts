import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/db/client';
import { auditLog, place, session, user } from '@/db/schema';
import { changeRole, dropCorrection, guidePlaces, people, setPlaceStatus, setSuspended } from '@/server/admin';
import { auth } from '@/server/auth';
import { accept, contributionsOf, proposeEdit } from '@/server/contributions';
import { directory } from '@/sources/directory';
import { localSource } from '@/sources/local-source';
import { person } from './helpers';
import { OAM_PLACE } from './oam-double';

describe('personnes', () => {
  it('garde toujours une personne à l’administration', async () => {
    const [admin, other] = [await person('admin'), await person('admin')];
    await expect(changeRole(admin.id, 'member', admin)).rejects.toThrow(/propre rôle/);
    await changeRole(other.id, 'member', admin);
    // Il n'en reste qu'une : personne ne peut l'enlever.
    await expect(changeRole(admin.id, 'member', other)).rejects.toThrow(/au moins un compte/);
    await expect(setSuspended(admin.id, true, other)).rejects.toThrow(/au moins un compte/);
    const [entry] = await db().select().from(auditLog);
    expect(entry).toMatchObject({ action: 'user.role_changed', detail: { avant: 'admin', après: 'member' } });
  });

  it('déconnecte un compte suspendu et refuse son retour', async () => {
    const admin = await person('admin');
    const credentials = { email: 'awa@exemple.test', password: 'mot-de-passe-long' };
    const { user: account } = await auth().api.signUpEmail({ body: { name: 'Awa', ...credentials } });
    expect(await db().select().from(session)).toHaveLength(1);
    await setSuspended(account.id, true, admin);
    expect(await db().select().from(session)).toHaveLength(0);
    await expect(auth().api.signInEmail({ body: credentials })).rejects.toThrow(/suspendu/);
    await setSuspended(account.id, false, admin);
    await expect(auth().api.signInEmail({ body: credentials })).resolves.toBeDefined();
  });

  it('ne laisse pas choisir son rôle à l’inscription', async () => {
    const body = { name: 'Awa', email: 'awa@exemple.test', password: 'mot-de-passe-long', role: 'admin' };
    await auth().api.signUpEmail({ body: body as never }).catch(() => undefined);
    const rows = await db().select().from(user).where(eq(user.email, 'awa@exemple.test'));
    expect(rows.every((row) => row.role === 'member')).toBe(true);
  });

  it('cherche un nom qui contient un signe spécial', async () => {
    await person('member', '100 % Awa');
    await person('member', 'Moussa');
    expect((await people({ text: '%', page: 1 })).rows.map((r) => r.name)).toEqual(['100 % Awa']);
  });
});

describe('lieux du guide', () => {
  it('retire, remet et rend sa fiche d’origine à un lieu', async () => {
    const admin = await person('admin');
    await setPlaceStatus('n1', 'hidden', admin);
    expect(await directory.get('n1')).toBe('hidden');
    expect((await guidePlaces({ kind: 'hidden', page: 1 })).total).toBe(1);
    await setPlaceStatus('n1', 'published', admin);
    expect(await directory.get('n1')).toMatchObject({ name: OAM_PLACE.name });
    await dropCorrection('n1', admin);
    expect(await directory.get('n1')).toMatchObject({ corrected: false });
    expect(await db().select().from(place)).toHaveLength(0);
    expect(await db().select().from(auditLog)).toHaveLength(3);
  });

  it('trouve un lieu sans ses accents', async () => {
    const [author, moderator] = [await person(), await person('moderator')];
    await proposeEdit(author.id, { placeId: 'n1', fields: { name: 'Hôpital Gabriel Touré' }, message: null });
    await accept((await contributionsOf(author.id))[0]!.id, moderator);
    expect((await guidePlaces({ text: 'hopital gabriel toure', page: 1 })).total).toBe(1);
    const { places } = await localSource.list({ near: OAM_PLACE.position, text: 'HOPITAL', limit: 10 });
    expect(places).toHaveLength(1);
  });
});

describe('recherche PostGIS', () => {
  it('filtre par rayon, zone, quartier et ouverture, en mètres', async () => {
    const at = (id: string, latitude: number, more = {}) => ({
      id, name: id, category: 'pharmacie', location: { latitude, longitude: -8 }, localityId: 'q1', localityName: 'Bolibana', ...more,
    });
    await db().insert(place).values([
      at('oap-pres', 12.6301, { openingHours: '24/7' }),
      at('oap-loin', 12.65, { localityId: 'q2', localityName: 'Hippodrome' }),
      at('oap-retire', 12.6302, { status: 'hidden' }),
    ]);
    const near = { latitude: 12.63, longitude: -8 };
    const ids = async (query: object) => (await localSource.list({ near, limit: 10, ...query })).places.map((p) => p.id);
    expect(await ids({})).toEqual(['oap-pres', 'oap-loin']);
    expect(await ids({ radiusMeters: 500 })).toEqual(['oap-pres']);
    expect(await ids({ bounds: [-8.01, 12.64, -7.99, 12.66] })).toEqual(['oap-loin']);
    expect(await ids({ localityId: 'q2' })).toEqual(['oap-loin']);
    expect(await ids({ openNow: true })).toEqual(['oap-pres']);
    const { places, nextCursor } = await localSource.list({ near, limit: 1 });
    expect(places[0]!.distanceMeters).toBeCloseTo(11.1, 0);
    expect((await localSource.list({ near, limit: 1 }, nextCursor!)).places[0]!.id).toBe('oap-loin');
  });
});
