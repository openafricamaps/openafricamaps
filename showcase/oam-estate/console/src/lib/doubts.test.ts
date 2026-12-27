import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doubts } from './doubts.ts';
import type { Card, Case, Listing, Member } from './types.ts';

const now = new Date('2026-12-20T12:00:00Z');
const owner: Member = { id: 'o', name: 'Moussa', phone: '', kind: 'person', role: 'member', since: '2026-01-01T00:00:00Z', suspended: false, listings: 1, reports: 0, demo: false };

function of(card: Partial<Card> = {}, listing: Partial<Listing> = {}, person: Partial<Member> = {}): Pick<Case, 'listing' | 'owner'> {
  return {
    listing: {
      card: { id: 'a', number: 1001, status: 'pending', deal: 'rent', kind: 'apartment', title: 'Appartement 3 pièces à Badalabougou', price: 200_000, surface: 80, furnished: false, locality: 'Badalabougou', exact: true, photoCount: 3, agency: false, demo: false, ...card },
      description: 'Salon ouvert, deux chambres.', features: [], hint: '', plusCode: '', photos: [],
      market: { median: 200_000, count: 8, perSquareMeter: false },
      ...listing,
    },
    owner: { ...owner, ...person },
  };
}
const texts = (given: ReturnType<typeof of>) => doubts(given, now).map((doubt) => doubt.text);

test('une annonce ordinaire ne lève aucun doute', () => assert.deepEqual(texts(of()), []));

test('un prix trop bas inquiète plus qu’un prix haut', () => {
  assert.equal(doubts(of({ price: 90_000 }), now)[0]?.level, 'stop');
  assert.equal(doubts(of({ price: 600_000 }), now)[0]?.level, 'look');
  assert.deepEqual(texts(of({ price: 150_000 })), []);
});

test('un terrain se compare au mètre carré', () => {
  const land = { kind: 'land', deal: 'sale', price: 30_000_000, surface: 300 } as const;
  assert.deepEqual(texts(of(land, { market: { median: 100_000, count: 6, perSquareMeter: true } })), []);
  assert.match(texts(of({ ...land, price: 9_000_000 }, { market: { median: 100_000, count: 6, perSquareMeter: true } }))[0]!, /sous l’habitude/);
});

test('le quartier du titre doit être celui du point, aux accents près', () => {
  assert.match(texts(of({ title: 'Studio à Hamdallaye' }))[0]!, /« Hamdallaye »/);
  assert.deepEqual(texts(of({ title: 'Studio à niarela', locality: 'Niaréla' })), []);
  assert.deepEqual(texts(of({ title: 'Bureaux à ACI 2000', locality: 'Hamdallaye ACI 2000' })), []);
});

test('un numéro dans le texte se voit, une surface et un prix non', () => {
  assert.match(texts(of({}, { description: 'Appelez le 70 12 34 56.' }))[0]!, /numéro de téléphone/);
  assert.deepEqual(texts(of({}, { description: 'Parcelle de 300 m², prix 12 000 F le m².' })), []);
});

test('l’argent demandé avant la visite passe devant tout le reste', () => {
  const found = doubts(of({ photoCount: 1 }, { description: 'Envoyez une avance par Orange Money avant la visite.' }), now);
  assert.equal(found[0]?.level, 'stop');
  assert.equal(found.length, 2);
  // Une caution ordinaire n'est pas un piège.
  assert.deepEqual(texts(of({}, { description: 'Un mois d’avance et deux mois de caution.' })), []);
});

test('un compte neuf ou déjà signalé se signale', () => {
  assert.deepEqual(texts(of({}, {}, { since: '2026-12-18T00:00:00Z', reports: 2 })), ['Compte créé il y a 2 jours.', 'Cet annonceur a déjà reçu 2 signalements.']);
});
