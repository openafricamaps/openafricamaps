// Les trois thèmes RÉELS de l'app : {'clair', 'sombre', 'black'}.
// Construits depuis brand.dart (couleur de marque + variante + mouvement) : aucune couleur ici.

import 'package:flutter/material.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';
import 'package:openafricamaps_mobile/utils/theme/brand.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:openafricamaps_mobile/utils/theme/motion_personality.dart';

Map<String, ThemeData> appThemes() {
  final built = buildThemes(AppPalette.fromAccent(brandAccent), appVariant, fontFamily: appFontFamily);
  return {
    for (final e in built.entries) e.key: withNativeTransitions(withMotion(e.value, appMotion)),
  };
}
