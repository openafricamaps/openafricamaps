import type { NameKeywordRule } from './name-keyword-rule';
import { CIVIC_NAME_RULES } from './name-rules-civic';
import { EVERYDAY_NAME_RULES } from './name-rules-everyday';
import { SERVICE_NAME_RULES } from './name-rules-services';

/**
 * Règle 4 de la classification : mots-clés du nom → catégorie, dans l'ordre
 * (la première règle dont un mot-clé apparaît dans le nom l'emporte).
 */
export const NAME_KEYWORD_RULES: readonly NameKeywordRule[] = [
  ...EVERYDAY_NAME_RULES,
  ...SERVICE_NAME_RULES,
  ...CIVIC_NAME_RULES,
];
