/**
 * Settings that can change while the service runs.
 *
 * A value chosen in the administration (table `settings`) wins over `.env`.
 * `SettingsService` fills the values below; code reads them with `setting()`
 * at the moment it needs them, never once at startup.
 */
let chosen: ReadonlyMap<string, string> = new Map();

export function setting(name: string): string | undefined {
  return chosen.get(name) ?? process.env[name];
}

export function applyChosen(values: ReadonlyMap<string, string>): void {
  chosen = values;
}

/** Whether the administration, rather than `.env`, gives this setting. */
export const isChosen = (name: string): boolean => chosen.has(name);

/**
 * Suffix of a cache key whose answer depends on these settings, so that a
 * change shows at once. Empty while the administration has changed none.
 */
export function chosenTag(...names: string[]): string {
  return names
    .filter(isChosen)
    .map((name) => `:${name}=${chosen.get(name)}`)
    .join('');
}
