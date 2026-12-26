// mobile-designer-v2 · design_tokens_test.dart
// Vérifie les règles maison dans le thème : aucune ombre, formes pilotées par la variante, retour = Iconsax arrow_left_1,
// palette construite depuis la couleur de l'APP (contrastes WCAG garantis, thèmes existants conservés tels quels).
// Emplacement dans le kit : test/ (imports déjà adaptés à la structure du kit).
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:openafricamaps_mobile/utils/theme/design_tokens.dart';
import 'package:openafricamaps_mobile/common/widgets/adaptive_platform.dart';

// Couleurs de TEST uniquement (teintes variées, y compris des cas difficiles : très claire, très sombre, grise).
// Dans l'app, la couleur de marque vient du fichier de marque, jamais d'ici.
final _testAccents = <String, Color>{
  for (final h in [0, 45, 60, 120, 180, 220, 265, 300]) 'h$h': HSLColor.fromAHSL(1, h.toDouble(), 0.7, 0.5).toColor(),
  'tres-claire': HSLColor.fromAHSL(1, 55, 0.9, 0.85).toColor(),
  'tres-sombre': HSLColor.fromAHSL(1, 230, 0.6, 0.12).toColor(),
  'grise': HSLColor.fromAHSL(1, 0, 0, 0.5).toColor(),
};

void main() {
  test('fromAccent : contrastes WCAG dans les 3 thèmes pour toutes les couleurs de marque', () {
    _testAccents.forEach((name, accent) {
      final p = AppPalette.fromAccent(accent);
      for (final (label, c) in [('clair', p.light), ('sombre', p.dark), ('black', p.black)]) {
        final s = c.scheme;
        String m(String what) => '$name/$label : $what';
        expect(contrastRatio(s.onSurface, s.surface), greaterThanOrEqualTo(7.0), reason: m('texte principal'));
        expect(contrastRatio(s.onSurfaceVariant, s.surface), greaterThanOrEqualTo(4.5), reason: m('texte secondaire'));
        expect(contrastRatio(s.primary, s.surface), greaterThanOrEqualTo(4.5), reason: m('accent sur fond'));
        expect(contrastRatio(s.onPrimary, s.primary), greaterThanOrEqualTo(4.5), reason: m('texte sur accent'));
        expect(contrastRatio(s.outline, s.surface), greaterThanOrEqualTo(3.0), reason: m('contour de champ'));
        expect(contrastRatio(c.extra.success, s.surface), greaterThanOrEqualTo(4.5), reason: m('succès'));
        expect(contrastRatio(c.extra.warning, s.surface), greaterThanOrEqualTo(4.5), reason: m('avertissement'));
      }
      expect(p.black.scheme.surface, const Color(0xFF000000), reason: '$name : fond du thème black');
      expect(p.dark.scheme.surface, isNot(const Color(0xFF000000)), reason: '$name : le sombre n\'est jamais #000');
    });
  });

  test('deux marques différentes → deux palettes différentes', () {
    final a = AppPalette.fromAccent(_testAccents['h0']!);
    final b = AppPalette.fromAccent(_testAccents['h220']!);
    expect(a.light.scheme.primary, isNot(b.light.scheme.primary));
    expect(a.dark.scheme.surface, isNot(b.dark.scheme.surface));
  });

  test('fromAccent garde la couleur exacte de la marque en clair quand elle est assez contrastée', () {
    final brand = HSLColor.fromAHSL(1, 220, 0.7, 0.35).toColor();
    expect(contrastRatio(brand, AppPalette.fromAccent(brand).light.scheme.surface), greaterThanOrEqualTo(4.5));
    expect(AppPalette.fromAccent(brand).light.scheme.primary, brand);
  });

  test('fromSchemes conserve les couleurs existantes de l\'app sans les modifier', () {
    final existingLight = ColorScheme.fromSeed(seedColor: _testAccents['h120']!);
    final existingDark = ColorScheme.fromSeed(seedColor: _testAccents['h120']!, brightness: Brightness.dark);
    final p = AppPalette.fromSchemes(light: existingLight, dark: existingDark);
    expect(p.light.scheme.primary, existingLight.primary);
    expect(p.light.scheme.surface, existingLight.surface);
    expect(p.dark.scheme.primary, existingDark.primary);
    expect(p.black.scheme.surface, const Color(0xFF000000));
    expect(p.black.scheme.primary, existingDark.primary);
  });

  testWidgets('themes : zéro ombre, formes pilotées par la variante, retour arrow_left_1', (t) async {
    final palette = AppPalette.fromAccent(_testAccents['h265']!);
    for (final v in [DesignVariant.soft, DesignVariant.sharp, DesignVariant.pill]) {
      final themes = buildThemes(palette, v);
      expect(themes.length, 3);
      for (final th in themes.values) {
        expect(th.cardTheme.elevation, 0);
        expect(th.appBarTheme.elevation, 0);
        expect(th.floatingActionButtonTheme.elevation, 0);
        expect(th.extension<DesignVariant>()!.name, v.name);
      }
    }
    await t.pumpWidget(MaterialApp(
      theme: buildThemes(palette, DesignVariant.pill)['clair'],
      home: Scaffold(
        appBar: AppBar(leading: const AppBackButton()),
        body: Builder(builder: (c) => AppSurface(child: Text('x', style: TextStyle(color: c.scheme.primary)))),
      ),
    ));
    final icon = t.widget<Icon>(find.descendant(of: find.byType(AppBackButton), matching: find.byType(Icon)));
    expect(icon.icon, IconsaxPlusLinear.arrow_left_1);
  });
}
