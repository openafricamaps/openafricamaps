import type { RouteManeuver } from './route-maneuver.types';
import { spokenDistance, actionPhrases, onStreet } from './instruction-phrases';

/**
 * Formulation des manœuvres — de la structure vers la phrase.
 *
 * POURQUOI CECI EXISTE, alors que `directions.controller.ts` pose que « le
 * texte des instructions reste au client, qui seul connaît la langue » :
 *
 * La raison invoquée là-bas est la LANGUE, pas le principe. On la respecte en
 * faisant de la langue un paramètre explicite (`language`) plutôt qu'une
 * supposition — et en laissant `/directions` inchangé, sans texte. Un
 * développeur qui veut formuler lui-même continue de le faire ; celui qui veut
 * juste faire parler son application n'a plus à réécrire ce moteur.
 *
 * Le texte vient de `lib/navigation/instruction-engine.ts` de l'application
 * OpenAfricaMaps, où il est éprouvé depuis des mois. Il est ici RÉDUIT à sa part
 * réutilisable : la formulation. Le choix du MOMENT où annoncer dépend de la
 * vitesse instantanée et de la position — il reste au client, qui seul les
 * connaît en temps réel.
 *
 * Le tutoiement est délibéré : c'est le registre du guidage vocal de OpenAfricaMaps. Les
 * fragments de phrase vivent dans `instruction-phrases.ts` ; l'enrichissement
 * d'un résultat d'itinéraire entier, dans `route-instructions-enrich.ts`.
 */

/** Langues formulées. Ajouter une langue, c'est ajouter une table, pas du code. */
export const SUPPORTED_LANGUAGES = ['fr'] as const;
export type InstructionLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Une manœuvre formulée : la phrase affichable et sa version parlée. */
export interface ManeuverInstruction {
  /** Phrase complète, pour l'affichage. */
  text: string;
  /**
   * Version brève, pour la synthèse vocale à l'approche immédiate. Toujours
   * plus courte que `text` : c'est ce qui évite qu'une annonce se termine
   * après le virage.
   */
  voice: string;
}

/**
 * Formule une manœuvre.
 *
 * `distanceMeters` est la distance À PARCOURIR AVANT elle — la sémantique de
 * `RouteManeuver.distanceMeters`, déjà corrigée par le moteur.
 */
export function phraseManeuver(
  maneuver: RouteManeuver,
  language: InstructionLanguage = 'fr',
  destinationName?: string,
): ManeuverInstruction {
  void language; // Une seule langue pour l'instant ; le paramètre fixe le contrat.

  const action = actionPhrases(maneuver);
  const distance = spokenDistance(maneuver.distanceMeters);

  if (maneuver.type === 'arrive') {
    const destination = destinationName ? ` : ${destinationName}` : '';
    return {
      text: `Dans ${distance}, tu arrives à destination${destination}`,
      voice: 'Tu arrives à destination',
    };
  }

  if (maneuver.type === 'depart') {
    return {
      text: `Tu démarres${onStreet(maneuver.streetName)}`,
      voice: 'Démarrage',
    };
  }

  // Manœuvre combinée : deux virages trop rapprochés pour être annoncés
  // séparément. Le moteur les a déjà fusionnés ; il reste à le dire en une
  // phrase, sans quoi le conducteur exécuterait la première et manquerait la
  // seconde.
  if (maneuver.secondary) {
    const second = actionPhrases(maneuver.secondary);
    return {
      text: `Dans ${distance}, ${action.full} puis tout de suite ${second.terse}`,
      voice: `${action.terse} puis ${second.terse}`,
    };
  }

  return {
    text: `Dans ${distance}, ${action.full}${onStreet(maneuver.streetName)}`,
    voice: action.full,
  };
}
