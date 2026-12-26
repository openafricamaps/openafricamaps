// mobile-designer-v2 · haptics.dart
// Vibrations : 4 intentions, anti-rafale, interrupteur de réglage.
// Dépendances : aucune. Emplacement dans le kit : lib/utils/device/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/services.dart';

/// Vibrations : une intention = un retour, jamais à chaque tap, jamais en rafale.
/// - `enabled` : à brancher sur un réglage « Vibrations » de l'app (et à désactiver pendant les tests).
/// - Anti-rafale : deux vibrations à moins de 120 ms d'intervalle n'en font qu'une.
abstract final class Haptics {
  static bool enabled = true;
  static const _minGap = Duration(milliseconds: 120);
  static DateTime _last = DateTime.fromMillisecondsSinceEpoch(0);

  static Future<void> _fire(Future<void> Function() vibrate) async {
    if (!enabled) return;
    final now = DateTime.now();
    if (now.difference(_last) < _minGap) return;
    _last = now;
    await vibrate();
  }

  /// Changement de sélection : onglet, sélecteur, segment. Le plus discret.
  static Future<void> select() => _fire(HapticFeedback.selectionClick);

  /// Bascule, like, appui significatif, seuil franchi (tirer pour rafraîchir, glisser pour supprimer).
  static Future<void> light() => _fire(HapticFeedback.lightImpact);

  /// Succès : coche tracée, paiement, objectif atteint, onboarding terminé.
  static Future<void> success() => _fire(HapticFeedback.mediumImpact);

  /// Erreur bloquante, action destructive confirmée.
  static Future<void> error() => _fire(HapticFeedback.heavyImpact);
}
