type Param = string | string[] | undefined;

/** Un filtre de l'adresse : le premier s'il est répété, rien s'il est vide. */
export const one = (value: Param): string | undefined => (Array.isArray(value) ? value[0] : value) || undefined;

export function pageOf(value: Param): number {
  const page = Number(one(value));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Une valeur parmi celles connues : le reste de l'adresse est ignoré. */
export function among<T extends string>(value: Param, known: readonly T[]): T | undefined {
  return known.find((item) => item === one(value));
}
