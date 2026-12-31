import type { Lang } from '../langue';

/** The words of the documentation around its pages. */
const en = {
  skip: 'Skip to content',
  title: 'Documentation',
  description: 'Maps, Routes, Places, Regions: every OpenAfricaMaps API, with its parameters, examples for the six SDKs and curl, and real answers.',
  brand: 'OpenAfricaMaps, home page',
  language: 'Language',
  theme: { label: 'Theme', light: 'Light', dark: 'Dark', system: 'System' },
  nav: { label: 'Main menu', docs: 'Overview', guides: 'Get started', sdks: 'SDKs', map: 'Try the map' },
  tryMap: 'Try the map',
  banner: 'Building with an agent? Copy a ready-made prompt for Claude Code, Codex, Cursor and others.',
  bannerLink: 'See the prompts',
  menu: { label: 'Documentation menu', close: 'Close the menu', open: 'Open the menu', home: 'Overview' },
  search: {
    button: 'Search', title: 'Search the documentation', placeholder: 'Search pages, endpoints, parameters, errors…',
    none: 'Nothing found. Try another word, for example “route”.', loading: 'Loading…', failed: 'The search could not load. Check your connection and try again.',
    start: 'Start here', move: 'to move', open: 'to open', leave: 'to close',
    kinds: { page: 'Pages', endpoint: 'Endpoints', guide: 'In the guides', field: 'Parameters and fields', error: 'Error codes', site: 'Map and website' },
  },
  home: {
    title: 'Build with OpenAfricaMaps',
    lead: 'Four families of APIs, six SDKs, one address: the one of your server. Find a place, draw a route, organize a round, know the territory.',
    start: 'Start here',
    agents: 'Build with your agent',
    agentsText: 'Pick yours: the prompt is copied, ready to paste. It tells the agent where the documentation is, what is easy to get wrong, and which file to keep the rules in.',
    categories: 'Categories',
    example: 'A first request',
    exampleLabel: 'Look for a pharmacy',
    more: 'More',
  },
  api: {
    right: (right: string) => `Key right: ${right}. In the examples, \`oam\` is the client created in [Get started](/docs/get-started). The answers are real, shortened.`,
    onPage: 'On this page', required: 'required', cost: (units: number) => `Cost: ${units} unit${units > 1 ? 's' : ''}`, try: 'Try it on the service',
    params: 'Parameters', body: 'Request body', fields: 'In the answer', answer: 'Answer', answerLabel: 'Answer, shortened',
    picture: 'The center of Bamako, with a marker A', languages: 'Language of the example', example: (language: string) => `Example with ${language}`,
    table: 'Table', command: 'Command', file: 'map.webp', other: 'answer', host: 'https://maps.example.org', endpoints: 'Endpoints',
  },
  agents: {
    button: 'Use with an agent', copyPage: 'Copy page as Markdown', viewPage: 'View as Markdown', copyFor: 'Copy the prompt for {name}',
    copied: 'Prompt for {name} copied. Paste it into your agent.', copiedPage: 'Page copied.', failed: 'The copy did not work. Try again.', prompts: 'Copy a prompt with this page',
    pick: 'Copy the prompt for', other: 'Another agent', copiedOther: 'Prompt copied. Paste it into your agent.',
  },
  sdks: {
    title: 'SDKs', overview: 'Overview',
    links: { package: 'Package on npm', pub: 'Package on pub.dev', maven: 'Package on Maven Central', packagist: 'Package on Packagist', swiftpm: 'Swift package', code: 'Code on GitHub', readme: 'README', example: 'Example', app: 'Sample application', changes: 'Changelog', problem: 'Report a problem' },
  },
  copy: 'Copy', copied: 'Copied',
  footer: {
    legal: 'Data © OpenStreetMap contributors, under the ODbL license.', previous: 'Previous', next: 'Next',
  },
  notFound: 'This page does not exist.',
};

export type DocsTexts = typeof en;

const fr: DocsTexts = {
  skip: 'Aller au contenu',
  title: 'Documentation',
  description: 'Maps, Routes, Places, Regions : chaque API d’OpenAfricaMaps, avec ses paramètres, des exemples pour les six SDK et curl, et de vraies réponses.',
  brand: 'OpenAfricaMaps, page d’accueil',
  language: 'Langue',
  theme: { label: 'Thème', light: 'Clair', dark: 'Sombre', system: 'Système' },
  nav: { label: 'Menu principal', docs: 'Vue d’ensemble', guides: 'Démarrer', sdks: 'SDK', map: 'Essayer la carte' },
  tryMap: 'Essayer la carte',
  banner: 'Vous travaillez avec un agent ? Copiez une consigne prête pour Claude Code, Codex, Cursor et d’autres.',
  bannerLink: 'Voir les consignes',
  menu: { label: 'Menu de la documentation', close: 'Fermer le menu', open: 'Ouvrir le menu', home: 'Vue d’ensemble' },
  search: {
    button: 'Chercher', title: 'Chercher dans la documentation', placeholder: 'Chercher une page, une demande, un paramètre, une erreur…',
    none: 'Rien trouvé. Essayez un autre mot, par exemple « trajet ».', loading: 'Chargement…', failed: 'La recherche n’a pas pu se charger. Vérifiez la connexion et réessayez.',
    start: 'Pour commencer', move: 'pour bouger', open: 'pour ouvrir', leave: 'pour fermer',
    kinds: { page: 'Pages', endpoint: 'Demandes', guide: 'Dans les guides', field: 'Paramètres et champs', error: 'Codes d’erreur', site: 'Carte et site' },
  },
  home: {
    title: 'Construire avec OpenAfricaMaps',
    lead: 'Quatre familles d’API, six SDK, une seule adresse : celle de votre serveur. Trouver un lieu, tracer un trajet, organiser une tournée, connaître le territoire.',
    start: 'Pour commencer',
    agents: 'Construire avec votre agent',
    agentsText: 'Choisissez le vôtre : la consigne est copiée, prête à coller. Elle dit à l’agent où est la documentation, ce qui trompe souvent, et dans quel fichier garder les règles.',
    categories: 'Catégories',
    example: 'Une première demande',
    exampleLabel: 'Chercher une pharmacie',
    more: 'Pour aller plus loin',
  },
  api: {
    right: (right) => `Droit de la clé : ${right}. Dans les exemples, \`oam\` est le client créé dans [Démarrer](/docs/demarrer). Les réponses sont réelles, raccourcies.`,
    onPage: 'Sur cette page', required: 'obligatoire', cost: (units) => `Coût : ${units} unité${units > 1 ? 's' : ''}`, try: 'Essayer sur le service',
    params: 'Paramètres', body: 'Corps de la demande', fields: 'Dans la réponse', answer: 'Réponse', answerLabel: 'Réponse, raccourcie',
    picture: 'Le centre de Bamako, avec un repère A', languages: 'Langage de l’exemple', example: (language) => `Exemple avec ${language}`,
    table: 'Tableau', command: 'Commande', file: 'carte.webp', other: 'reponse', host: 'https://cartes.exemple.org', endpoints: 'Demandes',
  },
  agents: {
    button: 'Avec un agent', copyPage: 'Copier la page en Markdown', viewPage: 'Voir en Markdown', copyFor: 'Copier la consigne pour {name}',
    copied: 'Consigne pour {name} copiée. Collez-la dans votre agent.', copiedPage: 'Page copiée.', failed: 'La copie n’a pas marché. Réessayez.', prompts: 'Copier une consigne avec cette page',
    pick: 'Copier la consigne pour', other: 'Un autre agent', copiedOther: 'Consigne copiée. Collez-la dans votre agent.',
  },
  sdks: {
    title: 'SDK', overview: 'Vue d’ensemble',
    links: { package: 'Paquet sur npm', pub: 'Paquet sur pub.dev', maven: 'Paquet sur Maven Central', packagist: 'Paquet sur Packagist', swiftpm: 'Paquet Swift', code: 'Code sur GitHub', readme: 'README', example: 'Exemple', app: 'Application d’exemple', changes: 'Changements', problem: 'Signaler un problème' },
  },
  copy: 'Copier', copied: 'Copié',
  footer: {
    legal: 'Données © les contributeurs d’OpenStreetMap, sous licence ODbL.', previous: 'Précédent', next: 'Suivant',
  },
  notFound: 'Cette page n’existe pas.',
};

export const DOCS: Record<Lang, DocsTexts> = { en, fr };
