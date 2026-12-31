import {
  defaultLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../settings/languages';
import type { ManeuverLandmark, RouteManeuver } from './route-maneuver.types';

export { SUPPORTED_LANGUAGES };
export type InstructionLanguage = SupportedLanguage;

interface ActionPhrasePair {
  full: string;
  terse: string;
}

interface LanguagePhrases {
  ordinals: readonly string[];
  arrive: ActionPhrasePair;
  roundaboutOrdinal: (ordinal: string) => ActionPhrasePair;
  roundaboutGeneric: ActionPhrasePair;
  uturn: ActionPhrasePair;
  right: ActionPhrasePair;
  left: ActionPhrasePair;
  slightRight: ActionPhrasePair;
  slightLeft: ActionPhrasePair;
  fork: ActionPhrasePair;
  merge: ActionPhrasePair;
  ramp: ActionPhrasePair;
  depart: ActionPhrasePair;
  straight: ActionPhrasePair;
  streetPrep: string;
  formatDistance: (meters: number) => string;
  departText: (streetPart: string) => string;
  departVoice: string;
  arriveText: (distance: string, destination: string) => string;
  arriveVoice: string;
  combinedText: (distance: string, first: string, second: string) => string;
  combinedVoice: (first: string, second: string) => string;
  stepText: (distance: string, action: string, streetPart: string) => string;
  landmark: Record<ManeuverLandmark['position'], (name: string) => string>;
}

function roundedMeters(meters: number): number {
  if (meters >= 100) return Math.round(meters / 50) * 50;
  return Math.max(10, Math.round(meters / 10) * 10);
}

export const PHRASES: Record<InstructionLanguage, LanguagePhrases> = {
  fr: {
    ordinals: [
      '',
      'première',
      'deuxième',
      'troisième',
      'quatrième',
      'cinquième',
      'sixième',
      'septième',
      'huitième',
    ],
    arrive: { full: 'tu es arrivé', terse: "c'est arrivé" },
    roundaboutOrdinal: (o) => ({
      full: `au rond-point, tu prends la ${o} sortie`,
      terse: `${o} sortie`,
    }),
    roundaboutGeneric: {
      full: 'au rond-point, tu prends la sortie',
      terse: 'au rond-point',
    },
    uturn: { full: 'tu fais demi-tour', terse: 'demi-tour' },
    right: { full: 'tu tournes à droite', terse: 'à droite' },
    left: { full: 'tu tournes à gauche', terse: 'à gauche' },
    slightRight: { full: 'tu serres à droite', terse: 'à droite' },
    slightLeft: { full: 'tu serres à gauche', terse: 'à gauche' },
    fork: { full: "à l'embranchement, tu continues", terse: 'tout droit' },
    merge: { full: 'tu rejoins la voie principale', terse: 'insère-toi' },
    ramp: { full: 'tu prends la bretelle', terse: 'la bretelle' },
    depart: { full: 'tu démarres', terse: 'départ' },
    straight: { full: 'tu continues tout droit', terse: 'tout droit' },
    streetPrep: 'sur',
    formatDistance: (meters) =>
      meters >= 1000
        ? `${(meters / 1000).toFixed(1).replace('.', ',')} kilomètres`
        : `${roundedMeters(meters)} mètres`,
    departText: (streetPart) => `Tu démarres${streetPart}`,
    departVoice: 'Démarrage',
    arriveText: (distance, destination) =>
      `Dans ${distance}, tu arrives à destination${destination ? ` : ${destination}` : ''}`,
    arriveVoice: 'Tu arrives à destination',
    combinedText: (distance, first, second) =>
      `Dans ${distance}, ${first} puis tout de suite ${second}`,
    combinedVoice: (first, second) => `${first} puis ${second}`,
    stepText: (distance, action, streetPart) =>
      `Dans ${distance}, ${action}${streetPart}`,
    landmark: {
      after: (name) => `après ${name}`,
      before: (name) => `juste avant ${name}`,
      at: (name) => `au niveau de ${name}`,
    },
  },
  en: {
    ordinals: ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'],
    arrive: { full: 'you have arrived', terse: 'arrived' },
    roundaboutOrdinal: (o) => ({
      full: `at the roundabout, take the ${o} exit`,
      terse: `${o} exit`,
    }),
    roundaboutGeneric: {
      full: 'at the roundabout, take the exit',
      terse: 'roundabout',
    },
    uturn: { full: 'make a U-turn', terse: 'U-turn' },
    right: { full: 'turn right', terse: 'right' },
    left: { full: 'turn left', terse: 'left' },
    slightRight: { full: 'keep right', terse: 'keep right' },
    slightLeft: { full: 'keep left', terse: 'keep left' },
    fork: { full: 'at the fork, continue', terse: 'straight' },
    merge: { full: 'merge onto the main road', terse: 'merge' },
    ramp: { full: 'take the ramp', terse: 'ramp' },
    depart: { full: 'head out', terse: 'start' },
    straight: { full: 'continue straight', terse: 'straight' },
    streetPrep: 'onto',
    formatDistance: (meters) =>
      meters >= 1000
        ? `${(meters / 1000).toFixed(1)} kilometers`
        : `${roundedMeters(meters)} meters`,
    departText: (streetPart) => `Head out${streetPart}`,
    departVoice: 'Head out',
    arriveText: (distance, destination) =>
      `In ${distance}, you arrive at your destination${destination ? `: ${destination}` : ''}`,
    arriveVoice: 'You have arrived',
    combinedText: (distance, first, second) =>
      `In ${distance}, ${first}, then immediately ${second}`,
    combinedVoice: (first, second) => `${first}, then ${second}`,
    stepText: (distance, action, streetPart) =>
      `In ${distance}, ${action}${streetPart}`,
    landmark: {
      after: (name) => `after ${name}`,
      before: (name) => `just before ${name}`,
      at: (name) => `at ${name}`,
    },
  },
  ar: {
    ordinals: [
      '',
      'الأول',
      'الثاني',
      'الثالث',
      'الرابع',
      'الخامس',
      'السادس',
      'السابع',
      'الثامن',
    ],
    arrive: { full: 'وصلت إلى وجهتك', terse: 'وصلت' },
    roundaboutOrdinal: (o) => ({
      full: `عند الدوار، اسلك المخرج ${o}`,
      terse: `المخرج ${o}`,
    }),
    roundaboutGeneric: {
      full: 'عند الدوار، اسلك المخرج',
      terse: 'عند الدوار',
    },
    uturn: { full: 'استدر للخلف', terse: 'استدارة' },
    right: { full: 'انعطف يميناً', terse: 'يميناً' },
    left: { full: 'انعطف يساراً', terse: 'يساراً' },
    slightRight: { full: 'الزم اليمين', terse: 'يميناً' },
    slightLeft: { full: 'الزم اليسار', terse: 'يساراً' },
    fork: { full: 'عند التفرع، واصل السير', terse: 'مباشرة' },
    merge: { full: 'اندمج في الطريق الرئيسي', terse: 'اندمج' },
    ramp: { full: 'اسلك المنحدر', terse: 'المنحدر' },
    depart: { full: 'انطلق', terse: 'انطلاق' },
    straight: { full: 'واصل السير مباشرة', terse: 'مباشرة' },
    streetPrep: 'نحو',
    formatDistance: (meters) =>
      meters >= 1000
        ? `${(meters / 1000).toFixed(1)} كيلومتر`
        : `${roundedMeters(meters)} متر`,
    departText: (streetPart) => `انطلق${streetPart}`,
    departVoice: 'انطلق',
    arriveText: (distance, destination) =>
      `بعد ${distance}، تصل إلى وجهتك${destination ? `: ${destination}` : ''}`,
    arriveVoice: 'وصلت إلى وجهتك',
    combinedText: (distance, first, second) =>
      `بعد ${distance}، ${first} ثم مباشرة ${second}`,
    combinedVoice: (first, second) => `${first} ثم ${second}`,
    stepText: (distance, action, streetPart) =>
      `بعد ${distance}، ${action}${streetPart}`,
    landmark: {
      after: (name) => `بعد ${name}`,
      before: (name) => `قبل ${name}`,
      at: (name) => `عند ${name}`,
    },
  },
  pt: {
    ordinals: [
      '',
      'primeira',
      'segunda',
      'terceira',
      'quarta',
      'quinta',
      'sexta',
      'sétima',
      'oitava',
    ],
    arrive: { full: 'chegou ao destino', terse: 'chegou' },
    roundaboutOrdinal: (o) => ({
      full: `na rotunda, saia na ${o} saída`,
      terse: `${o} saída`,
    }),
    roundaboutGeneric: {
      full: 'na rotunda, saia',
      terse: 'rotunda',
    },
    uturn: { full: 'faça inversão de marcha', terse: 'retorno' },
    right: { full: 'vire à direita', terse: 'à direita' },
    left: { full: 'vire à esquerda', terse: 'à esquerda' },
    slightRight: { full: 'mantenha-se à direita', terse: 'à direita' },
    slightLeft: { full: 'mantenha-se à esquerda', terse: 'à esquerda' },
    fork: { full: 'na bifurcação, siga em frente', terse: 'em frente' },
    merge: { full: 'entre na via principal', terse: 'entre' },
    ramp: { full: 'pegue o acesso', terse: 'acesso' },
    depart: { full: 'inicie o trajeto', terse: 'início' },
    straight: { full: 'siga em frente', terse: 'em frente' },
    streetPrep: 'na',
    formatDistance: (meters) =>
      meters >= 1000
        ? `${(meters / 1000).toFixed(1).replace('.', ',')} quilômetros`
        : `${roundedMeters(meters)} metros`,
    departText: (streetPart) => `Inicie o trajeto${streetPart}`,
    departVoice: 'Início',
    arriveText: (distance, destination) =>
      `Em ${distance}, chega ao destino${destination ? `: ${destination}` : ''}`,
    arriveVoice: 'Chegou ao destino',
    combinedText: (distance, first, second) =>
      `Em ${distance}, ${first} e logo depois ${second}`,
    combinedVoice: (first, second) => `${first}, depois ${second}`,
    stepText: (distance, action, streetPart) =>
      `Em ${distance}, ${action}${streetPart}`,
    landmark: {
      after: (name) => `depois de ${name}`,
      before: (name) => `logo antes de ${name}`,
      at: (name) => `junto a ${name}`,
    },
  },
  sw: {
    ordinals: [
      '',
      'ya kwanza',
      'ya pili',
      'ya tatu',
      'ya nne',
      'ya tano',
      'ya sita',
      'ya saba',
      'ya nane',
    ],
    arrive: { full: 'umefika mwisho wa safari', terse: 'umefika' },
    roundaboutOrdinal: (o) => ({
      full: `kwenye mzunguko, chukua njia ${o}`,
      terse: `njia ${o}`,
    }),
    roundaboutGeneric: {
      full: 'kwenye mzunguko, toka',
      terse: 'mzunguko',
    },
    uturn: { full: 'geuka nyuma', terse: 'geuka' },
    right: { full: 'pinda kulia', terse: 'kulia' },
    left: { full: 'pinda kushoto', terse: 'kushoto' },
    slightRight: { full: 'endelea upande wa kulia', terse: 'kulia' },
    slightLeft: { full: 'endelea upande wa kushoto', terse: 'kushoto' },
    fork: { full: 'kwenye njia panda, endelea', terse: 'moja kwa moja' },
    merge: { full: 'ingia barabara kuu', terse: 'ingia' },
    ramp: { full: 'chukua njia ya pembeni', terse: 'pembeni' },
    depart: { full: 'anza safari', terse: 'anza' },
    straight: { full: 'endelea moja kwa moja', terse: 'moja kwa moja' },
    streetPrep: 'katika',
    formatDistance: (meters) =>
      meters >= 1000
        ? `kilomita ${(meters / 1000).toFixed(1)}`
        : `mita ${roundedMeters(meters)}`,
    departText: (streetPart) => `Anza safari${streetPart}`,
    departVoice: 'Anza safari',
    arriveText: (distance, destination) =>
      `Baada ya ${distance}, utafika unakoenda${destination ? `: ${destination}` : ''}`,
    arriveVoice: 'Umefika unakoenda',
    combinedText: (distance, first, second) =>
      `Baada ya ${distance}, ${first} kisha mara moja ${second}`,
    combinedVoice: (first, second) => `${first} kisha ${second}`,
    stepText: (distance, action, streetPart) =>
      `Baada ya ${distance}, ${action}${streetPart}`,
    landmark: {
      after: (name) => `baada ya ${name}`,
      before: (name) => `kabla ya ${name}`,
      at: (name) => `kwenye ${name}`,
    },
  },
};

export function spokenDistance(
  meters: number,
  language: InstructionLanguage = defaultLanguage(),
): string {
  return PHRASES[language].formatDistance(meters);
}

export function actionPhrases(
  maneuver: Pick<RouteManeuver, 'type' | 'modifier' | 'exit'>,
  language: InstructionLanguage = defaultLanguage(),
): ActionPhrasePair {
  const { type, modifier, exit } = maneuver;
  const p = PHRASES[language];

  if (type === 'arrive') return p.arrive;

  if (type === 'roundabout') {
    const ordinal =
      exit && exit > 0 && exit < p.ordinals.length ? p.ordinals[exit] : null;
    return ordinal ? p.roundaboutOrdinal(ordinal) : p.roundaboutGeneric;
  }

  switch (modifier) {
    case 'uturn':
      return p.uturn;
    case 'right':
    case 'sharp right':
      return p.right;
    case 'left':
    case 'sharp left':
      return p.left;
    case 'slight right':
      return p.slightRight;
    case 'slight left':
      return p.slightLeft;
    default:
      break;
  }

  if (type === 'fork') return p.fork;
  if (type === 'merge') return p.merge;
  if (type === 'ramp') return p.ramp;
  if (type === 'depart') return p.depart;
  return p.straight;
}

export function onStreet(
  name: string | null,
  language: InstructionLanguage = defaultLanguage(),
): string {
  const trimmed = (name ?? '').trim();
  return trimmed ? ` ${PHRASES[language].streetPrep} ${trimmed}` : '';
}
