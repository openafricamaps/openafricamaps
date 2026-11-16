import { stat } from 'fs/promises';

/**
 * Un extrait plus vieux que cela est retéléchargé.
 *
 * Geofabrik reconstruit ses fichiers chaque jour. Retélécharger 173 Mo à chaque
 * exécution serait un gâchis ; garder un extrait d'un mois ferait travailler sur
 * des données périmées sans le dire.
 */
export const MAX_EXTRACT_AGE_MS = 24 * 60 * 60 * 1000;

/** Chemin du cache si un fichier frais (< 24 h) y existe déjà, sinon `null`. */
export async function freshCacheEntry(
  target: string,
  onProgress?: (message: string) => void,
): Promise<string | null> {
  try {
    const info = await stat(target);
    if (Date.now() - info.mtimeMs < MAX_EXTRACT_AGE_MS) {
      onProgress?.(
        `Extrait en cache (${(info.size / 1e6).toFixed(0)} Mo), moins de 24 h.`,
      );
      return target;
    }
  } catch {
    /* absent du cache : on télécharge */
  }
  return null;
}
