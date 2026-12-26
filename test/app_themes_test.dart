import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/utils/theme/app_themes.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('appThemes() fournit les trois thèmes de l\'app', () {
    final themes = appThemes();
    expect(themes.keys, containsAll(['clair', 'sombre', 'black']));
    expect(themes['clair']!.brightness, Brightness.light);
    expect(themes['sombre']!.brightness, Brightness.dark);
    expect(themes['black']!.colorScheme.surface, const Color(0xFF000000));
  });

  test('chaque thème a ses extensions et aucune ombre', () {
    for (final theme in appThemes().values) {
      expect(theme.extension<AppColors>(), isNotNull);
      expect(theme.extension<DesignVariant>(), isNotNull);
      expect(theme.cardTheme.elevation, 0);
      expect(theme.appBarTheme.elevation, 0);
    }
  });
}
