import { defaultLanguage } from '../../settings/languages';
import type { RouteManeuver } from './route-maneuver.types';
import {
  PHRASES,
  SUPPORTED_LANGUAGES,
  actionPhrases,
  onStreet,
  spokenDistance,
  type InstructionLanguage,
} from './instruction-phrases';

export { SUPPORTED_LANGUAGES, type InstructionLanguage };

/** Une manœuvre formulée : la phrase affichable et sa version parlée. */
export interface ManeuverInstruction {
  /** Phrase complète, pour l'affichage. */
  text: string;
  /** Version brève, pour la synthèse vocale à l'approche immédiate. */
  voice: string;
}

/**
 * Formule une manœuvre dans l'une des langues supportées (`fr`, `en`, `ar`, `pt`, `sw`).
 */
export function phraseManeuver(
  maneuver: RouteManeuver,
  language: InstructionLanguage = defaultLanguage(),
  destinationName?: string,
): ManeuverInstruction {
  const phrases = PHRASES[language];
  const action = actionPhrases(maneuver, language);
  const distance = spokenDistance(maneuver.distanceMeters, language);

  if (maneuver.type === 'arrive') {
    return {
      text: phrases.arriveText(distance, destinationName?.trim() ?? ''),
      voice: phrases.arriveVoice,
    };
  }

  if (maneuver.type === 'depart') {
    return {
      text: phrases.departText(onStreet(maneuver.streetName, language)),
      voice: phrases.departVoice,
    };
  }

  if (maneuver.secondary) {
    const second = actionPhrases(maneuver.secondary, language);
    return {
      text: phrases.combinedText(distance, action.full, second.terse),
      voice: phrases.combinedVoice(action.terse, second.terse),
    };
  }

  if (!maneuver.streetName && maneuver.landmark) {
    const { name, position } = maneuver.landmark;
    const where = ` ${phrases.landmark[position](name)}`;
    return {
      text: phrases.stepText(distance, action.full, where),
      voice: `${action.full}${where}`,
    };
  }

  return {
    text: phrases.stepText(
      distance,
      action.full,
      onStreet(maneuver.streetName, language),
    ),
    voice: action.full,
  };
}
