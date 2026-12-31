import { defaultLanguage } from '../../settings/languages';
import type { RouteManeuver } from './route-maneuver.types';
import type { RouteResult } from './routing.types';
import { phraseManeuver, type InstructionLanguage } from './instructions';

/** Manœuvre enrichie de sa formulation, telle que l'API la renvoie. */
export type InstructedManeuver = RouteManeuver & {
  instruction: string;
  voiceInstruction: string;
};

/**
 * Enrichit un résultat d'itinéraire de ses instructions.
 *
 * Ne modifie rien d'existant : les champs structurés restent intacts, le texte
 * s'ajoute. Un client qui ignore `instruction` reçoit exactement ce que
 * `/directions` lui aurait donné.
 */
export function withInstructions(
  result: RouteResult,
  language: InstructionLanguage = defaultLanguage(),
  destinationName?: string,
) {
  return {
    engine: result.engine,
    language,
    routes: result.routes.map((route) => ({
      ...route,
      legs: route.legs.map((leg) => ({
        ...leg,
        maneuvers: leg.maneuvers.map((maneuver): InstructedManeuver => {
          const phrased = phraseManeuver(maneuver, language, destinationName);
          return {
            ...maneuver,
            instruction: phrased.text,
            voiceInstruction: phrased.voice,
          };
        }),
      })),
    })),
  };
}
