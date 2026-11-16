/**
 * Filtre « pays » du back-office. Le pays est accepté par code ISO2 (lisible
 * dans une URL) autant que par identifiant.
 */

/** Valeur conventionnelle signifiant « aucun filtre ». */
const ALL_COUNTRIES = 'ALL';

/**
 * Un code ISO 3166-1 fait 2 caractères (alpha-2) ou 3 (alpha-3) ; un `cuid()`
 * en fait 25. Le seuil est donc large et sans ambiguïté possible.
 */
const MAX_ISO_CODE_LENGTH = 3;

/** Vrai quand la valeur demande réellement un filtrage. */
export function isCountryScoped(codeOrId?: string | null): codeOrId is string {
  return Boolean(codeOrId && codeOrId !== ALL_COUNTRIES);
}

/**
 * Condition Prisma pour un modèle qui déclare une RELATION `country` (`Place`).
 * Renvoie `{}` hors périmètre pays, pour être étalée sans condition :
 * `{ status: 'PENDING', ...countryWhere(country) }`.
 *
 * ⚠️ Pas pour un modèle qui ne porte que le scalaire `countryId`
 * (`TrafficElement`) : Prisma y refuse `country`. Utiliser
 * `resolveCountryIdWhere`.
 */
export function countryWhere(
  codeOrId?: string | null,
): Record<string, unknown> {
  if (!isCountryScoped(codeOrId)) return {};

  return codeOrId.length <= MAX_ISO_CODE_LENGTH
    ? { country: { code: codeOrId.toUpperCase() } }
    : { countryId: codeOrId };
}

/** Le strict minimum attendu du client Prisma — évite de dépendre du type complet. */
interface CountryLookup {
  country: {
    findFirst(args: {
      where: Record<string, unknown>;
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
}

/**
 * Condition Prisma pour un modèle qui ne porte que le SCALAIRE `countryId`
 * (`TrafficElement`) : le code ISO est d'abord résolu en identifiant.
 *
 * Pays inconnu : condition qui ne correspond à RIEN — un filtre qui échoue
 * ferme la porte, il ne l'ouvre jamais à tous les pays.
 */
export async function resolveCountryIdWhere(
  prisma: CountryLookup,
  codeOrId?: string | null,
): Promise<Record<string, unknown>> {
  if (!isCountryScoped(codeOrId)) return {};

  const id = await resolveCountryId(prisma, codeOrId);
  return { countryId: id ? id : { in: [] } };
}

/** Résout un code ISO2 ou un identifiant vers l'identifiant du pays, ou `null`. */
export async function resolveCountryId(
  prisma: CountryLookup,
  codeOrId: string,
): Promise<string | null> {
  const country = await prisma.country.findFirst({
    where:
      codeOrId.length <= MAX_ISO_CODE_LENGTH
        ? { code: codeOrId.toUpperCase() }
        : { id: codeOrId },
    select: { id: true },
  });
  return country?.id ?? null;
}

/**
 * Condition Prisma pour un modèle qui n'atteint le pays QU'À TRAVERS son lieu
 * (`Review`, `PlaceReport`).
 *
 * Ces tables n'ont pas de colonne `countryId` — et il ne faut pas leur en
 * ajouter une : le pays d'un avis est, par construction, celui du lieu qu'il
 * commente. Le dupliquer créerait deux vérités à tenir synchronisées.
 */
export function countryWhereViaPlace(
  codeOrId?: string | null,
): Record<string, unknown> {
  if (!isCountryScoped(codeOrId)) return {};
  return { place: countryWhere(codeOrId) };
}
