import { setting } from './runtime-settings';

export const SUPPORTED_LANGUAGES = ['fr', 'en', 'ar', 'pt', 'sw'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Language of the answers when the request does not ask for one. */
export function defaultLanguage(): SupportedLanguage {
  const chosen = setting('OAM_DEFAULT_LANGUAGE')?.trim().toLowerCase();
  return SUPPORTED_LANGUAGES.find((language) => language === chosen) ?? 'fr';
}
