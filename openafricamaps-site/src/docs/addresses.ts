import { inLang, type Lang } from '../langue';

type Both = Record<Lang, string>;

/** The guides: a file in `guides/en` and one in `guides/fr`, each with its own address. */
export const GUIDES: Array<{ slug: Both; name: Both; text: Both }> = [
  { slug: { en: 'get-started', fr: 'demarrer' }, name: { en: 'Get started', fr: 'Démarrer' }, text: { en: 'From nothing to your first map, in three steps.', fr: 'De rien à votre première carte, en trois étapes.' } },
  { slug: { en: 'keys-errors-limits', fr: 'cles-erreurs-limites' }, name: { en: 'Keys, errors and limits', fr: 'Clés, erreurs et limites' }, text: { en: 'What to know before you put an app online.', fr: 'Ce qu’il faut savoir avant de mettre en ligne.' } },
  { slug: { en: 'javascript', fr: 'javascript' }, name: { en: 'SDK for JavaScript', fr: 'SDK for JavaScript' }, text: { en: 'The map, the address field and the guidance, in a web page.', fr: 'La carte, le champ d’adresse et le guidage, dans une page web.' } },
  { slug: { en: 'flutter', fr: 'flutter' }, name: { en: 'SDK for Flutter', fr: 'SDK for Flutter' }, text: { en: 'The same, in an Android or iOS app.', fr: 'La même chose, dans une application Android ou iOS.' } },
  { slug: { en: 'more-sdks', fr: 'autres-sdk' }, name: { en: 'React Native, Kotlin, Swift, Laravel', fr: 'React Native, Kotlin, Swift, Laravel' }, text: { en: 'The same methods, in the language of your project.', fr: 'Les mêmes méthodes, dans le langage de votre projet.' } },
  { slug: { en: 'offline', fr: 'hors-ligne' }, name: { en: 'Work without a network', fr: 'Travailler sans réseau' }, text: { en: 'Keep a whole city in the phone.', fr: 'Garder une ville entière dans le téléphone.' } },
  { slug: { en: 'migrate', fr: 'migrer' }, name: { en: 'Move from Google Maps or Mapbox', fr: 'Venir de Google Maps ou Mapbox' }, text: { en: 'Keep almost all of your code.', fr: 'Garder presque tout votre code.' } },
];

export const docsHref = (lang: Lang, slug = '') => inLang(lang, slug ? `/docs/${slug}` : '/docs');

/** The same page in the other language. */
export function twin(from: Lang, to: Lang, slug: string): string {
  return GUIDES.find((guide) => guide.slug[from] === slug)?.slug[to] ?? slug;
}
