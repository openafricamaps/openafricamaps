import 'server-only';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db/client';
import { user as userTable } from '@/db/schema';
import { can, type Permission, type Role } from '@/domain/roles';
import { auth } from './auth';

export interface Viewer {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/**
 * La personne connectée, ou null. Son rôle et sa suspension sont relus dans la
 * base à chaque requête : un droit retiré l'est tout de suite.
 */
export const viewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const [row] = await db()
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      role: userTable.role,
      suspendedAt: userTable.suspendedAt,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id));
  if (!row || row.suspendedAt) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
});

/** Pour une page : envoie se connecter, puis revient. */
export async function requireViewer(returnTo: string): Promise<Viewer> {
  const person = await viewer();
  if (!person) redirect(`/connexion?retour=${encodeURIComponent(returnTo)}`);
  return person;
}

export class NotAllowed extends Error {
  constructor(message = 'Vous n’avez pas ce droit.') {
    super(message);
    this.name = 'NotAllowed';
  }
}

/** Pour une action : refuse, sans redirection. */
export async function requirePermission(permission: Permission): Promise<Viewer> {
  const person = await viewer();
  if (!person) throw new NotAllowed('Connectez-vous pour continuer.');
  if (!can(person.role, permission)) throw new NotAllowed();
  return person;
}

/**
 * Pour une page d'administration. Chaque page l'appelle : une mise en page de
 * Next.js ne se recalcule pas quand on passe d'une page à l'autre. Sans le
 * droit, la page n'existe pas.
 */
export async function requirePage(permission: Permission, returnTo: string): Promise<Viewer> {
  const person = await requireViewer(returnTo);
  if (!can(person.role, permission)) notFound();
  return person;
}
