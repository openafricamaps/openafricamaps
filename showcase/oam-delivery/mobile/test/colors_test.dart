import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

double _contrast(Color a, Color b) {
  final (one, two) = (a.computeLuminance(), b.computeLuminance());
  return (max(one, two) + 0.05) / (min(one, two) + 0.05);
}

void main() {
  for (final theme in AppTheme.values.skip(1)) {
    test('${theme.name} : chaque texte se lit sur son fond', () {
      final data = themeOf(theme);
      final s = data.colorScheme;
      final c = data.extension<AppColors>()!;
      final texts = <String, (Color, List<Color>)>{
        'encre': (
          s.onSurface,
          [s.surface, s.surfaceContainer, s.surfaceContainerHigh, c.track, c.claySoft, c.errorSoft],
        ),
        'encre douce': (s.onSurfaceVariant, [s.surface, s.surfaceContainer, s.surfaceContainerHigh, c.track]),
        'bissap': (s.primary, [s.surface, s.surfaceContainer]),
        'sur bissap': (s.onPrimary, [s.primary]),
        'sur plaque': (c.onPlate, [c.plate, c.plateDeep]),
        'feuille': (c.leaf, [s.surface, s.surfaceContainer, c.leafSoft]),
        'sur feuille': (c.onLeaf, [c.leaf]),
        'argile': (c.clay, [s.surface, s.surfaceContainer, c.claySoft]),
        'erreur': (s.error, [s.surface, s.surfaceContainer, c.errorSoft]),
        'sur erreur': (s.onError, [s.error]),
      };
      for (final MapEntry(key: name, value: (ink, grounds)) in texts.entries) {
        for (final ground in grounds) {
          expect(_contrast(ink, ground), greaterThanOrEqualTo(4.5), reason: '$name sur $ground');
        }
      }
      // Un trait qui porte un sens : 3:1.
      expect(_contrast(c.rim, s.surface), greaterThanOrEqualTo(3));
      expect(_contrast(s.outline, s.surfaceContainer), greaterThanOrEqualTo(3));
    });
  }
}
