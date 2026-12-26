import 'package:flutter/material.dart';
import 'package:openafricamaps/openafricamaps.dart';

extension MapThemeContext on BuildContext {
  /// Le fond de carte suit le thème de l'app.
  OamMapTheme get mapTheme =>
      Theme.of(this).brightness == Brightness.dark ? OamMapTheme.dark : OamMapTheme.light;
}
