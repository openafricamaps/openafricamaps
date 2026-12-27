import { francs, plural } from './format.ts';
import type { Case } from './types.ts';

export interface Doubt {
  /** `stop` : presque sûrement un problème. `look` : à regarder. */
  level: 'stop' | 'look';
  text: string;
}

const PHONE = /(?:\d[\s.\-]?){8,}/;
const MONEY = /orange money|wave|moov|mobicash|sama money|western union|acompte|avance|d[ée]p[ôo]t/i;
const BEFORE_VISIT = /avant (?:la |toute |une )?visite/i;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/**
 * Ce que la console repère seule, pour que l'œil aille au bon endroit. Elle ne
 * décide rien : une annonce sans doute se lit quand même.
 */
export function doubts({ listing, owner }: Pick<Case, 'listing' | 'owner'>, now: Date): Doubt[] {
  const { card, market } = listing;
  const found: Doubt[] = [];
  const text = `${card.title} ${listing.description} ${listing.hint}`;

  if (MONEY.test(text) && BEFORE_VISIT.test(text)) found.push({ level: 'stop', text: 'Le texte demande de l’argent avant la visite.' });

  if (market && card.price) {
    const compared = market.perSquareMeter && card.surface ? card.price / card.surface : card.price;
    const ratio = compared / market.median;
    const usual = `${francs(market.median)}${market.perSquareMeter ? ' le m²' : ''} sur ${plural(market.count, 'annonce')}`;
    if (ratio <= 0.5) found.push({ level: 'stop', text: `Prix au moins deux fois sous l’habitude du quartier (${usual}).` });
    else if (ratio >= 2.5) found.push({ level: 'look', text: `Prix ${ratio.toFixed(1).replace('.', ',')} fois l’habitude du quartier (${usual}).` });
  }

  const said = /(?:^|\s)à\s+([^,.]+)$/.exec(card.title)?.[1];
  if (said && card.locality && !plain(card.locality).includes(plain(said)) && !plain(said).includes(plain(card.locality))) {
    found.push({ level: 'look', text: `Le titre dit « ${said} », le point est à ${card.locality}.` });
  }
  if (PHONE.test(text)) found.push({ level: 'look', text: 'Un numéro de téléphone est écrit dans le texte.' });
  if (card.photoCount < 2) found.push({ level: 'look', text: 'Une seule photo.' });
  if (card.deal === 'sale' && listing.papers === 'none') found.push({ level: 'look', text: 'Vente sans aucun papier.' });

  const age = Math.floor((now.getTime() - new Date(owner.since).getTime()) / 86_400_000);
  if (age < 7) found.push({ level: 'look', text: age < 1 ? 'Compte créé aujourd’hui.' : `Compte créé il y a ${plural(age, 'jour')}.` });
  if (owner.reports > 0) found.push({ level: 'look', text: `Cet annonceur a déjà reçu ${plural(owner.reports, 'signalement')}.` });
  return found.sort((a, b) => Number(b.level === 'stop') - Number(a.level === 'stop'));
}
