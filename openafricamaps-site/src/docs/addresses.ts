import { inLang, type Lang } from '../langue';

type Both = Record<Lang, string>;

export interface Guide { slug: Both; name: Both; text: Both }

/** The guides of the menu: a file in `guides/en` and one in `guides/fr`, each with its own address. */
export const GUIDES: Guide[] = [
  { slug: { en: 'get-started', fr: 'demarrer' }, name: { en: 'Get started', fr: 'Démarrer' }, text: { en: 'From nothing to your first map, in three steps.', fr: 'De rien à votre première carte, en trois étapes.' } },
  { slug: { en: 'keys-errors-limits', fr: 'cles-erreurs-limites' }, name: { en: 'Keys, errors and limits', fr: 'Clés, erreurs et limites' }, text: { en: 'What to know before you put an app online.', fr: 'Ce qu’il faut savoir avant de mettre en ligne.' } },
  { slug: { en: 'sdks', fr: 'sdks' }, name: { en: 'SDKs', fr: 'SDK' }, text: { en: 'JavaScript, React Native, Flutter, Kotlin, Swift, Laravel: pick yours.', fr: 'JavaScript, React Native, Flutter, Kotlin, Swift, Laravel : choisissez le vôtre.' } },
  { slug: { en: 'offline', fr: 'hors-ligne' }, name: { en: 'Work without a network', fr: 'Travailler sans réseau' }, text: { en: 'Keep a whole city in the phone.', fr: 'Garder une ville entière dans le téléphone.' } },
  { slug: { en: 'admin', fr: 'admin' }, name: { en: 'Manage your service', fr: 'Gérer son service' }, text: { en: 'The administration: countries, keys, settings, imports.', fr: 'L’administration : pays, clés, réglages, imports.' } },
  { slug: { en: 'countries-boundaries', fr: 'pays-limites' }, name: { en: 'Countries and boundaries', fr: 'Pays et limites' }, text: { en: 'Add a country, and choose where its boundaries come from.', fr: 'Ajouter un pays, et choisir d’où viennent ses limites.' } },
  { slug: { en: 'production', fr: 'mise-en-ligne' }, name: { en: 'Put it online', fr: 'Mettre en ligne' }, text: { en: 'Domain name, HTTPS, backup and updates.', fr: 'Nom de domaine, HTTPS, sauvegarde et mises à jour.' } },
  { slug: { en: 'migrate', fr: 'migrer' }, name: { en: 'Move from Google Maps or Mapbox', fr: 'Venir de Google Maps ou Mapbox' }, text: { en: 'Keep almost all of your code.', fr: 'Garder presque tout votre code.' } },
];

/** `npm`, `pub`, `maven`, `packagist`: the name of the package, once it is published. `swiftpm`: the address of its repository. `folder`, `example`, `app`: in the repository. */
export interface Sdk extends Guide { tab: string; folder: string; npm?: string; pub?: string; maven?: string; packagist?: string; swiftpm?: string; example?: string; app: string }

const sdk = (slug: string, tab: string, text: Both, places: Pick<Sdk, 'folder' | 'npm' | 'pub' | 'maven' | 'packagist' | 'swiftpm' | 'example' | 'app'>): Sdk => ({ slug: { en: slug, fr: slug }, name: { en: `SDK for ${tab}`, fr: `SDK for ${tab}` }, tab, text, ...places });

/** One SDK, one page: the tabs of the page `sdks`. They are guides too, but the menu only shows `sdks`. */
export const SDKS: Sdk[] = [
  sdk('javascript', 'JavaScript', { en: 'The map, the address field and the guidance, in a web page.', fr: 'La carte, le champ d’adresse et le guidage, dans une page web.' }, { folder: 'sdk', npm: '@openafricamaps/sdk', example: 'examples/map', app: 'oam-places' }),
  sdk('react-native', 'React Native', { en: 'Components and hooks for Android and iOS.', fr: 'Des composants et des hooks pour Android et iOS.' }, { folder: 'react-native', npm: '@openafricamaps/react-native', example: 'example', app: 'oam-ride' }),
  sdk('flutter', 'Flutter', { en: 'Widgets for Android, iOS and the web.', fr: 'Des widgets pour Android, iOS et le web.' }, { folder: 'flutter', pub: 'openafricamaps', app: 'oam-delivery' }),
  sdk('kotlin', 'Kotlin', { en: 'Jetpack Compose on Android, and Java servers.', fr: 'Jetpack Compose sur Android, et les serveurs Java.' }, { folder: 'kotlin', maven: 'io.github.openafricamaps/openafricamaps-android', app: 'oam-estate' }),
  sdk('swift', 'Swift', { en: 'SwiftUI on iOS, and Swift on macOS and Linux.', fr: 'SwiftUI sur iOS, et Swift sur macOS et Linux.' }, { folder: 'swift', swiftpm: 'https://github.com/openafricamaps/openafricamaps-swift', app: 'oam-estate' }),
  sdk('laravel', 'Laravel', { en: 'A facade, a Blade map and a fake service for your tests.', fr: 'Une façade, une carte Blade et un faux service pour vos tests.' }, { folder: 'laravel', packagist: 'openafricamaps/laravel', app: 'oam-fleet' }),
];

/** Every page written in Markdown. */
export const WRITTEN: Guide[] = GUIDES.flatMap((guide) => (guide.slug.en === 'sdks' ? [guide, ...SDKS] : [guide]));

/** The page `sdks` or one of its tabs. */
export const isSdkPage = (slug: string) => slug === 'sdks' || SDKS.some((item) => item.slug.en === slug);

export const REPOSITORY = 'https://github.com/openafricamaps/openafricamaps';
export type LinkKind = 'package' | 'pub' | 'maven' | 'packagist' | 'swiftpm' | 'code' | 'readme' | 'example' | 'app' | 'changes' | 'problem';

/** Where the packages and the code are, for the page `sdks` or one of its tabs. */
export function sdkLinks(slug: string): Array<{ kind: LinkKind; href: string }> {
  const item = SDKS.find((one) => one.slug.en === slug);
  const code = `${REPOSITORY}/tree/main/OpenAfricaMaps/sdks${item ? `/${item.folder}` : ''}`;
  return [
    ...(!item || item.npm ? [{ kind: 'package' as const, href: item ? `https://www.npmjs.com/package/${item.npm}` : 'https://www.npmjs.com/org/openafricamaps' }] : []),
    ...SDKS.filter((one) => one.pub && (!item || one === item)).map((one) => ({ kind: 'pub' as const, href: `https://pub.dev/packages/${one.pub}` })),
    ...SDKS.filter((one) => one.maven && (!item || one === item)).map((one) => ({ kind: 'maven' as const, href: `https://central.sonatype.com/artifact/${one.maven}` })),
    ...SDKS.filter((one) => one.packagist && (!item || one === item)).map((one) => ({ kind: 'packagist' as const, href: `https://packagist.org/packages/${one.packagist}` })),
    ...SDKS.filter((one) => one.swiftpm && (!item || one === item)).map((one) => ({ kind: 'swiftpm' as const, href: one.swiftpm! })),
    { kind: 'code', href: code },
    ...(item ? [{ kind: 'readme' as const, href: `${REPOSITORY}/blob/main/OpenAfricaMaps/sdks/${item.folder}/README.md` }] : []),
    ...(item?.example ? [{ kind: 'example' as const, href: `${code}/${item.example}` }] : []),
    { kind: 'app', href: `${REPOSITORY}/tree/main/showcase${item ? `/${item.app}` : ''}` },
    { kind: 'changes', href: `${REPOSITORY}/blob/main/OpenAfricaMaps/CHANGELOG.md` },
    { kind: 'problem', href: `${REPOSITORY}/issues` },
  ];
}

export const docsHref = (lang: Lang, slug = '') => inLang(lang, slug ? `/docs/${slug}` : '/docs');

/** The same page in the other language. */
export function twin(from: Lang, to: Lang, slug: string): string {
  return WRITTEN.find((guide) => guide.slug[from] === slug)?.slug[to] ?? slug;
}
