import { defaultLanguage } from '../../settings/languages';
import type { InstructionLanguage } from '../routing/instruction-phrases';

/** Points cardinaux, dans le sens horaire depuis le nord. */
export const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Cardinal = (typeof CARDINALS)[number];

/** En deçà, le bruit GPS dépasse la distance : une direction serait inventée. */
const BESIDE_METERS = 15;

export function cardinalOf(bearingDegrees: number): Cardinal {
  const normalized = ((bearingDegrees % 360) + 360) % 360;
  return CARDINALS[Math.round(normalized / 45) % 8];
}

interface AddressPhrases {
  directions: Record<Cardinal, string>;
  beside: (name: string) => string;
  away: (meters: number, direction: string, name: string) => string;
}

const PHRASES: Record<InstructionLanguage, AddressPhrases> = {
  fr: {
    directions: {
      N: 'au nord',
      NE: 'au nord-est',
      E: "à l'est",
      SE: 'au sud-est',
      S: 'au sud',
      SW: 'au sud-ouest',
      W: "à l'ouest",
      NW: 'au nord-ouest',
    },
    beside: (name) => `À côté de ${name}`,
    away: (meters, direction, name) => `À ${meters} m ${direction} de ${name}`,
  },
  en: {
    directions: {
      N: 'north',
      NE: 'northeast',
      E: 'east',
      SE: 'southeast',
      S: 'south',
      SW: 'southwest',
      W: 'west',
      NW: 'northwest',
    },
    beside: (name) => `Next to ${name}`,
    away: (meters, direction, name) => `${meters} m ${direction} of ${name}`,
  },
  ar: {
    directions: {
      N: 'شمال',
      NE: 'شمال شرق',
      E: 'شرق',
      SE: 'جنوب شرق',
      S: 'جنوب',
      SW: 'جنوب غرب',
      W: 'غرب',
      NW: 'شمال غرب',
    },
    beside: (name) => `بجانب ${name}`,
    away: (meters, direction, name) =>
      `على بعد ${meters} م ${direction} ${name}`,
  },
  pt: {
    directions: {
      N: 'a norte',
      NE: 'a nordeste',
      E: 'a leste',
      SE: 'a sudeste',
      S: 'a sul',
      SW: 'a sudoeste',
      W: 'a oeste',
      NW: 'a noroeste',
    },
    beside: (name) => `Ao lado de ${name}`,
    away: (meters, direction, name) => `A ${meters} m ${direction} de ${name}`,
  },
  sw: {
    directions: {
      N: 'kaskazini',
      NE: 'kaskazini-mashariki',
      E: 'mashariki',
      SE: 'kusini-mashariki',
      S: 'kusini',
      SW: 'kusini-magharibi',
      W: 'magharibi',
      NW: 'kaskazini-magharibi',
    },
    beside: (name) => `Karibu na ${name}`,
    away: (meters, direction, name) =>
      `Mita ${meters} ${direction} mwa ${name}`,
  },
};

/**
 * Adresse telle qu'on la donnerait de vive voix, là où les rues n'ont ni nom
 * ni numéro : « À 40 m au nord de Pharmacie du Fleuve, Bolibana, Bamako ».
 */
export function humanAddress(
  parts: {
    landmark: {
      name: string;
      distanceMeters: number;
      direction: Cardinal | null;
    } | null;
    /** Du plus précis au plus large ; les répétitions sont retirées. */
    areas: string[];
  },
  language: InstructionLanguage = defaultLanguage(),
): string {
  const { landmark } = parts;
  const phrases = PHRASES[language];
  const lead = !landmark
    ? []
    : landmark.distanceMeters < BESIDE_METERS || !landmark.direction
      ? [phrases.beside(landmark.name)]
      : [
          phrases.away(
            Math.round(landmark.distanceMeters / 10) * 10,
            phrases.directions[landmark.direction],
            landmark.name,
          ),
        ];

  const seen = new Set<string>();
  const areas = parts.areas.filter((name) => {
    const key = name.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...lead, ...areas].join(', ');
}
