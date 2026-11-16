/**
 * Résolution de la chaîne de connexion pour les scripts CLI.
 *
 * Trois scripts (`import-osm-traffic`, `register-offline-region`,
 * `seed-traffic-elements`) réimplémentaient chacun cette même logique :
 * `--url=`, `--url <valeur>` / `-u <valeur>`, une URL postgres passée en
 * position, puis le repli sur les variables d'environnement. Mutualisée ici
 * pour que tout nouveau script CLI en profite sans la recopier.
 */
export function resolveConnectionStringFromArgs(
  argv: string[] = process.argv.slice(2),
): string {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--url=')) {
      return argv[i].replace('--url=', '').trim();
    }
    if (argv[i] === '--url' || argv[i] === '-u') {
      if (argv[i + 1]) return argv[i + 1].trim();
    }
    if (
      argv[i].startsWith('postgresql://') ||
      argv[i].startsWith('postgres://')
    ) {
      return argv[i].trim();
    }
  }

  return (
    process.env.EXTERNAL_DATABASE_URL ||
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5433/oam?schema=public'
  );
}
