import 'server-only';
import { ZodError } from 'zod';
import { Refused } from '@/server/contributions';
import { TooMany } from '@/server/quota';
import { NotAllowed } from '@/server/session';
import { SourceUnavailable } from '@/sources/place-source';

export type ActionResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; message: string; fields?: Record<string, string> };

/**
 * Exécute une action et traduit ses refus. Une erreur inattendue est notée
 * côté serveur, et la personne reçoit une phrase sans détail technique.
 */
export async function attempt<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of error.issues) {
        const path = issue.path.filter((part) => part !== 'fields').join('.');
        fields[path] ??= issue.message;
      }
      return { ok: false, message: 'Vérifiez les champs signalés.', fields };
    }
    if (error instanceof Refused) {
      return {
        ok: false,
        message: error.message,
        fields: error.field ? { [error.field]: error.message } : undefined,
      };
    }
    if (error instanceof TooMany) {
      const minutes = Math.max(1, Math.ceil((error.retryAt.getTime() - Date.now()) / 60_000));
      return { ok: false, message: `Beaucoup d’envois en peu de temps. Réessayez dans ${minutes} min.` };
    }
    if (error instanceof NotAllowed) return { ok: false, message: error.message };
    if (error instanceof SourceUnavailable) {
      return { ok: false, message: 'Le service de cartes ne répond pas. Réessayez dans un moment.' };
    }
    console.error(error);
    return { ok: false, message: 'Quelque chose n’a pas marché de notre côté. Réessayez.' };
  }
}
