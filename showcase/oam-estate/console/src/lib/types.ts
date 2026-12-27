/** Les réponses du serveur, telles que `Models.kt` et `Moderation.kt` les écrivent. */

export type Deal = 'rent' | 'sale';
export type Kind = 'apartment' | 'house' | 'land' | 'office' | 'shop';
export type Status = 'draft' | 'pending' | 'published' | 'paused' | 'rejected' | 'suspended' | 'closed' | 'expired';
export type Role = 'member' | 'moderator' | 'admin';

export interface Point {
  latitude: number;
  longitude: number;
}

export interface Card {
  id: string;
  number: number;
  status: Status;
  deal: Deal;
  kind: Kind;
  title: string;
  price?: number;
  previousPrice?: number;
  surface?: number;
  rooms?: number;
  bedrooms?: number;
  furnished: boolean;
  locality?: string;
  area?: string;
  point?: Point;
  exact: boolean;
  photo?: string;
  photoCount: number;
  publishedAt?: string;
  agency: boolean;
  demo: boolean;
}

export interface Listing {
  card: Card;
  description: string;
  advanceMonths?: number;
  depositMonths?: number;
  feeMonths?: number;
  moveIn?: number;
  bathrooms?: number;
  floor?: number;
  features: string[];
  papers?: string;
  hint: string;
  plusCode: string;
  photos: { id: string; url: string; small: string; width: number; height: number }[];
  market?: { median: number; count: number; perSquareMeter: boolean };
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  kind: 'person' | 'agency';
  role: Role;
  since: string;
  suspended: boolean;
  listings: number;
  reports: number;
  demo: boolean;
}

export interface Report {
  id: string;
  listing: Card;
  reason: string;
  details: string;
  by: string;
  createdAt: string;
  closedAt?: string;
  outcome?: 'kept' | 'suspended';
}

export interface Entry {
  id: number;
  actor: string;
  action: string;
  target: string;
  listingId?: string;
  note: string;
  createdAt: string;
}

export interface Case {
  listing: Listing;
  spot?: Point;
  landmark: string;
  owner: Member;
  reviewNote: string;
  twins: Card[];
  reports: Report[];
  history: Entry[];
}

export interface QueueCard {
  card: Card;
  owner: string;
  ownerPhone: string;
  submittedAt?: string;
  reports: number;
}

export interface Page {
  listings: QueueCard[];
  total: number;
}

export interface Summary {
  pending: number;
  oldestPending?: string;
  reports: number;
  published: number;
  rent: number;
  sale: number;
  members: number;
  messagesThisWeek: number;
  days: { day: string; count: number }[];
  localities: { name: string; count: number }[];
}

export interface Me {
  id: string;
  phone: string;
  name: string;
  role: Role;
  demo: boolean;
}

/** Ce que rend une action : fait, ou la phrase du serveur. */
export type Outcome = { ok: true } | { ok: false; message: string; fields?: Record<string, string> };
