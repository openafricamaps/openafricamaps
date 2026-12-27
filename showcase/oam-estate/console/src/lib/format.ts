import type { Card, Deal, Kind, Role, Status } from './types.ts';

const whole = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
// L'heure de Bamako, quel que soit le réglage du serveur ou du poste.
const zone = 'Africa/Bamako';
const dayFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: zone, day: 'numeric', month: 'long', year: 'numeric' });
const momentFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: zone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const count = (value: number) => whole.format(value);
export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${Math.abs(value) < 2 ? one : many}`;
export const francs = (value: number) => `${whole.format(value)} F`;
export const price = (card: Pick<Card, 'price' | 'deal'>) =>
  card.price === undefined ? 'Prix absent' : `${francs(card.price)}${card.deal === 'rent' ? ' / mois' : ''}`;
export const day = (iso: string) => dayFormat.format(new Date(iso));
export const moment = (iso: string) => momentFormat.format(new Date(iso));

/** « 3 h », « 2 jours » : le temps passé, sans fausse précision. */
export function since(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / 1440)} jours`;
}

export const phone = (value: string) => value.replace(/^(\+\d{3})(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');

export const KIND: Record<Kind, string> = {
  apartment: 'Appartement',
  house: 'Maison',
  land: 'Terrain',
  office: 'Bureaux',
  shop: 'Boutique',
};
export const DEAL: Record<Deal, string> = { rent: 'À louer', sale: 'À vendre' };
export const STATUS: Record<Status, string> = {
  draft: 'Brouillon',
  pending: 'À relire',
  published: 'En ligne',
  paused: 'En pause',
  rejected: 'Refusée',
  suspended: 'Retirée',
  closed: 'Conclue',
  expired: 'Expirée',
};
export const ROLE: Record<Role, string> = { member: 'Membre', moderator: 'Relecture', admin: 'Administration' };
export const PAPERS: Record<string, string> = {
  title_deed: 'Titre foncier',
  occupancy_permit: 'Permis d’occuper',
  allotment_letter: 'Lettre d’attribution',
  none: 'Aucun papier',
};
export const REASON: Record<string, string> = {
  scam: 'Arnaque',
  taken: 'Déjà pris',
  wrong_price: 'Prix différent',
  wrong_place: 'Mauvais endroit',
  stolen_photos: 'Photos volées',
  other: 'Autre',
};
export const FEATURE: Record<string, string> = {
  water: 'Eau courante',
  electricity: 'Électricité',
  prepaid_meter: 'Compteur à carte',
  borehole: 'Forage',
  generator: 'Groupe électrogène',
  solar: 'Panneaux solaires',
  air_conditioning: 'Climatisation',
  internet: 'Internet',
  parking: 'Stationnement',
  courtyard: 'Cour',
  garden: 'Jardin',
  terrace: 'Terrasse',
  guard: 'Gardien',
  kitchen: 'Cuisine équipée',
  fenced: 'Clôturé',
  paved_road: 'Rue goudronnée',
};
export const ACTION: Record<string, string> = {
  'listing.publish': 'a publié',
  'listing.reject': 'a refusé',
  'listing.suspend': 'a retiré',
  'report.kept': 'a classé un signalement sur',
  'report.suspended': 'a retiré, après signalement,',
  'member.suspend': 'a suspendu',
  'member.restore': 'a rétabli',
  'member.role': 'a changé le rôle de',
};
