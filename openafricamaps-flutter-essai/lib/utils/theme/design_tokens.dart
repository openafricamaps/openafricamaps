// mobile-designer-v2 · design_tokens.dart
// LE SEUL fichier qui contient des valeurs de couleur, de rayon et de densité. Tout le reste de l'app lit le thème.
//
//   • Couleurs  : AppPalette (3 thèmes : clair, sombre, black) construite depuis la couleur de marque de L'APP
//                 (`AppPalette.fromAccent`) ou depuis ses thèmes existants (`AppPalette.fromSchemes`). Aucune palette par défaut.
//   • Formes    : DesignVariant (rayons, densité, style de surface) : changer de variante change le design
//                 sans toucher un seul widget (voir mobile-designer/references/design-dynamique.md).
//   • Aucune ombre : le thème met toutes les élévations à 0 ; on sépare par surface, bordure 1 px et espace.
//
// Utilisation :
//   final themes = buildThemes(AppPalette.fromAccent(brandAccent), DesignVariant.soft);   // {'clair','sombre','black'}
//   // brandAccent = la couleur de marque de l'app, déclarée une seule fois dans son fichier de marque.
//   MaterialApp(theme: themes['clair'], darkTheme: themes['sombre'], ...)   // black : choix explicite dans les réglages
//   Dans un widget : context.scheme.primary · context.colors.success · context.shape.card · context.gap(16)
// Dépendances : aucune. Analysé avec flutter analyze (Flutter 3.47).

import 'package:flutter/material.dart';

// ── 1. Rôles de couleur hors ColorScheme ─────────────────────────────────────
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.success,
    required this.warning,
    required this.onPhotoScrim,
    required this.skeletonBase,
    required this.skeletonHighlight,
  });

  final Color success; // statut positif (toujours doublé d'une icône ou d'un texte)
  final Color warning; // avertissement
  final Color onPhotoScrim; // pastille translucide posée sur une photo (retour, favori…)
  final Color skeletonBase; // fond des skeletons
  final Color skeletonHighlight; // balayage des skeletons

  @override
  AppColors copyWith({Color? success, Color? warning, Color? onPhotoScrim, Color? skeletonBase, Color? skeletonHighlight}) => AppColors(
        success: success ?? this.success,
        warning: warning ?? this.warning,
        onPhotoScrim: onPhotoScrim ?? this.onPhotoScrim,
        skeletonBase: skeletonBase ?? this.skeletonBase,
        skeletonHighlight: skeletonHighlight ?? this.skeletonHighlight,
      );

  @override
  AppColors lerp(AppColors? other, double t) => other == null
      ? this
      : AppColors(
          success: Color.lerp(success, other.success, t)!,
          warning: Color.lerp(warning, other.warning, t)!,
          onPhotoScrim: Color.lerp(onPhotoScrim, other.onPhotoScrim, t)!,
          skeletonBase: Color.lerp(skeletonBase, other.skeletonBase, t)!,
          skeletonHighlight: Color.lerp(skeletonHighlight, other.skeletonHighlight, t)!,
        );
}

// ── 2. Palette : un ColorScheme + les rôles supplémentaires pour chacun des 3 thèmes ─
@immutable
class ThemeColors {
  const ThemeColors(this.scheme, this.extra);
  final ColorScheme scheme;
  final AppColors extra;
}

/// Les trois thèmes (clair, sombre, black) d'UNE app. Aucune palette n'est fournie par défaut : chaque app construit
/// la sienne depuis SA couleur de marque ou depuis SES thèmes existants. Deux apps n'ont donc jamais la même couleur.
///
///   • `AppPalette.fromAccent(couleurDeMarque)` : l'app n'a qu'une couleur de marque → les trois thèmes sont générés
///     autour d'elle (neutres teintés de sa teinte, contrastes WCAG ≥ 4,5:1 garantis, accent éclairci et désaturé
///     en sombre et en black).
///   • `AppPalette.fromSchemes(light:, dark:, black:)` : l'app a déjà ses `ColorScheme` (charte, Figma, thème existant)
///     → on les garde tels quels, seuls les rôles manquants (succès, avertissement, skeleton…) sont ajoutés.
///   La couleur de marque est déclarée UNE fois (ex. `lib/utils/theme/brand.dart`), jamais dans un écran.
@immutable
class AppPalette {
  const AppPalette({required this.light, required this.dark, required this.black});
  final ThemeColors light;
  final ThemeColors dark;
  final ThemeColors black;

  /// Palette complète depuis la couleur de marque de l'app. [neutralHue] : teinte des gris (défaut : celle de la marque).
  factory AppPalette.fromAccent(Color accent, {double? neutralHue}) {
    final base = HSLColor.fromColor(accent);
    final hue = neutralHue ?? base.hue;
    final sat = base.saturation;

    Color hsl(double h, double s, double l) => HSLColor.fromAHSL(1, h % 360, s.clamp(0.0, 1.0), l.clamp(0.0, 1.0)).toColor();

    // Éclaircit ou assombrit [c] par pas de 2 % jusqu'à atteindre [min] contre [bg] (garde teinte et saturation).
    Color reach(Color c, Color bg, double min, {required bool lighten}) {
      var h = HSLColor.fromColor(c);
      for (var i = 0; i < 50 && _contrast(h.toColor(), bg) < min; i++) {
        h = h.withLightness((h.lightness + (lighten ? 0.02 : -0.02)).clamp(0.0, 1.0));
      }
      return h.toColor();
    }

    // Texte posé SUR l'accent : le plus contrasté entre un presque-blanc et un presque-noir teintés.
    Color onColor(Color bg) {
      final light = hsl(hue, 0.10, 0.99);
      final dark = hsl(hue, 0.30, 0.04);
      return _contrast(light, bg) >= _contrast(dark, bg) ? light : dark;
    }

    ThemeColors build({
      required Brightness brightness,
      required Color surface,
      required Color container,
      required Color containerHigh,
      required Color outlineVariant,
      required Color outline,
      required Color onSurface,
      required Color onSurfaceVariant,
      required Color primary,
      required Color error,
      required Color success,
      required Color warning,
      required Color scrim,
    }) {
      final onPrimary = onColor(primary);
      final container1 = HSLColor.fromColor(primary);
      final primaryContainer = brightness == Brightness.light
          ? hsl(container1.hue, container1.saturation * 0.7, 0.92)
          : hsl(container1.hue, container1.saturation * 0.5, 0.18);
      return ThemeColors(
        ColorScheme(
          brightness: brightness,
          primary: primary,
          onPrimary: onPrimary,
          primaryContainer: primaryContainer,
          onPrimaryContainer: primary,
          secondary: onSurfaceVariant,
          onSecondary: onColor(onSurfaceVariant),
          error: error,
          onError: onColor(error),
          surface: surface,
          onSurface: onSurface,
          onSurfaceVariant: onSurfaceVariant,
          surfaceContainer: container,
          surfaceContainerHigh: containerHigh,
          outline: outline,
          outlineVariant: outlineVariant,
        ),
        AppColors(
          success: success,
          warning: warning,
          onPhotoScrim: scrim,
          skeletonBase: containerHigh,
          skeletonHighlight: outlineVariant,
        ),
      );
    }

    // ── clair : l'accent exact de la marque si ses contrastes suffisent, sinon assombri au minimum ──
    final lSurface = hsl(hue, 0.04, 0.97);
    var lPrimary = accent;
    // Contraste exigé contre le fond de page : il vaut aussi pour le presque-blanc posé sur l'accent (plus clair que le fond).
    if (_contrast(lPrimary, lSurface) < 4.5) lPrimary = reach(lPrimary, lSurface, 4.5, lighten: false);
    final light = build(
      brightness: Brightness.light,
      surface: lSurface,
      container: hsl(hue, 0.03, 0.995),
      containerHigh: hsl(hue, 0.06, 0.93),
      outlineVariant: hsl(hue, 0.08, 0.86),
      outline: reach(hsl(hue, 0.05, 0.70), lSurface, 3.0, lighten: false),
      onSurface: hsl(hue, 0.20, 0.11),
      onSurfaceVariant: reach(hsl(hue, 0.08, 0.50), lSurface, 4.5, lighten: false),
      primary: lPrimary,
      error: reach(hsl(5, 0.65, 0.50), lSurface, 4.5, lighten: false),
      success: reach(hsl(145, 0.55, 0.40), lSurface, 4.5, lighten: false),
      warning: reach(hsl(38, 0.75, 0.50), lSurface, 4.5, lighten: false),
      scrim: hsl(hue, 0.04, 0.97).withValues(alpha: 0.9),
    );

    // ── sombre : fond le plus sombre, surfaces de plus en plus claires, accent désaturé et éclairci ──
    final dSurface = hsl(hue, 0.20, 0.08);
    // Contraste exigé contre le fond ET contre le presque-noir posé sur l'accent.
    final dOn = hsl(hue, 0.30, 0.04);
    final dPrimary = reach(reach(hsl(base.hue, sat * 0.85, base.lightness.clamp(0.45, 0.70)), dSurface, 4.5, lighten: true), dOn, 4.5, lighten: true);
    final dark = build(
      brightness: Brightness.dark,
      surface: dSurface,
      container: hsl(hue, 0.16, 0.12),
      containerHigh: hsl(hue, 0.14, 0.17),
      outlineVariant: hsl(hue, 0.10, 0.26),
      outline: reach(hsl(hue, 0.08, 0.40), dSurface, 3.0, lighten: true),
      onSurface: hsl(hue, 0.06, 0.90),
      onSurfaceVariant: reach(hsl(hue, 0.06, 0.60), dSurface, 4.5, lighten: true),
      primary: dPrimary,
      error: reach(hsl(5, 0.60, 0.60), dSurface, 4.5, lighten: true),
      success: reach(hsl(145, 0.45, 0.50), dSurface, 4.5, lighten: true),
      warning: reach(hsl(38, 0.55, 0.55), dSurface, 4.5, lighten: true),
      scrim: dSurface.withValues(alpha: 0.6),
    );

    // ── black (AMOLED) : #000 en fond de page SEULEMENT, accent encore plus désaturé ──
    const bSurface = Color(0xFF000000);
    final bPrimary = reach(reach(hsl(base.hue, sat * 0.75, base.lightness.clamp(0.45, 0.68)), bSurface, 4.5, lighten: true), dOn, 4.5, lighten: true);
    final black = build(
      brightness: Brightness.dark,
      surface: bSurface,
      container: hsl(hue, 0.14, 0.06),
      containerHigh: hsl(hue, 0.12, 0.10),
      outlineVariant: hsl(hue, 0.08, 0.20),
      outline: reach(hsl(hue, 0.06, 0.36), bSurface, 3.0, lighten: true),
      onSurface: hsl(hue, 0.03, 0.87),
      onSurfaceVariant: reach(hsl(hue, 0.04, 0.56), bSurface, 4.5, lighten: true),
      primary: bPrimary,
      error: reach(hsl(5, 0.50, 0.58), bSurface, 4.5, lighten: true),
      success: reach(hsl(145, 0.40, 0.48), bSurface, 4.5, lighten: true),
      warning: reach(hsl(38, 0.50, 0.52), bSurface, 4.5, lighten: true),
      scrim: bSurface.withValues(alpha: 0.6),
    );
    return AppPalette(light: light, dark: dark, black: black);
  }

  /// Garde les `ColorScheme` EXISTANTS de l'app (charte, Figma, thème déjà codé) : aucune couleur n'est modifiée.
  /// Seuls les rôles absents d'un ColorScheme (succès, avertissement, skeleton, voile sur photo) sont ajoutés.
  /// Sans [black], il est dérivé du sombre (fond #000, surfaces plus sombres) ; fournis le tien s'il existe.
  factory AppPalette.fromSchemes({required ColorScheme light, required ColorScheme dark, ColorScheme? black, AppColors? lightExtra, AppColors? darkExtra, AppColors? blackExtra}) {
    AppColors extra(ColorScheme s, AppColors? given) {
      if (given != null) return given;
      final isDark = s.brightness == Brightness.dark;
      Color tone(double hue, double sat, double l) => HSLColor.fromAHSL(1, hue, sat, isDark ? l + 0.18 : l).toColor();
      return AppColors(
        success: tone(145, 0.5, 0.36),
        warning: tone(38, 0.7, 0.42),
        onPhotoScrim: s.surface.withValues(alpha: isDark ? 0.6 : 0.9),
        skeletonBase: s.surfaceContainerHigh,
        skeletonHighlight: s.outlineVariant,
      );
    }

    final derivedBlack = black ??
        dark.copyWith(
          surface: const Color(0xFF000000),
          surfaceContainer: Color.lerp(const Color(0xFF000000), dark.surfaceContainer, 0.45),
          surfaceContainerHigh: Color.lerp(const Color(0xFF000000), dark.surfaceContainerHigh, 0.55),
        );
    return AppPalette(
      light: ThemeColors(light, extra(light, lightExtra)),
      dark: ThemeColors(dark, extra(dark, darkExtra)),
      black: ThemeColors(derivedBlack, extra(derivedBlack, blackExtra)),
    );
  }
}

/// Rapport de contraste WCAG entre deux couleurs (≥ 4,5 texte courant, ≥ 3 grand texte et composants).
double _contrast(Color a, Color b) {
  final la = a.computeLuminance(), lb = b.computeLuminance();
  final hi = la > lb ? la : lb, lo = la > lb ? lb : la;
  return (hi + 0.05) / (lo + 0.05);
}

/// Version publique pour les tests et les audits.
double contrastRatio(Color a, Color b) => _contrast(a, b);

// ── 3. Variante de design : formes, densité, surfaces ────────────────────────
enum SurfaceStyle {
  tonal, // carte = un cran plus claire/sombre que le fond + bordure fine
  outlined, // carte = fond de page + bordure franche
  filled, // carte = surface haute, sans bordure en clair (bordure fine en sombre et black)
}

@immutable
class DesignVariant extends ThemeExtension<DesignVariant> {
  const DesignVariant({
    required this.name,
    required this.component,
    required this.card,
    required this.sheet,
    required this.borderWidth,
    required this.density,
    required this.surfaceStyle,
  });

  final String name;
  final double component; // boutons, champs, puces : UNE valeur
  final double card;
  final double sheet;
  final double borderWidth; // 1 par défaut
  final double density; // multiplicateur d'espacement : 0,85 compact · 1 confortable · 1,2 aéré
  final SurfaceStyle surfaceStyle;

  // Quelques ADN de départ (mobile-designer/references/design-dynamique.md). Ajoute les tiens : c'est le but.
  static const soft = DesignVariant(name: 'soft', component: 12, card: 16, sheet: 28, borderWidth: 1, density: 1, surfaceStyle: SurfaceStyle.tonal);
  static const sharp = DesignVariant(name: 'sharp', component: 4, card: 6, sheet: 12, borderWidth: 1, density: 0.9, surfaceStyle: SurfaceStyle.outlined);
  static const pill = DesignVariant(name: 'pill', component: 999, card: 28, sheet: 36, borderWidth: 1, density: 1.1, surfaceStyle: SurfaceStyle.filled);
  static const airy = DesignVariant(name: 'airy', component: 20, card: 24, sheet: 32, borderWidth: 1, density: 1.25, surfaceStyle: SurfaceStyle.filled);
  static const dense = DesignVariant(name: 'dense', component: 8, card: 10, sheet: 16, borderWidth: 1, density: 0.85, surfaceStyle: SurfaceStyle.outlined);

  @override
  DesignVariant copyWith({String? name, double? component, double? card, double? sheet, double? borderWidth, double? density, SurfaceStyle? surfaceStyle}) =>
      DesignVariant(
        name: name ?? this.name,
        component: component ?? this.component,
        card: card ?? this.card,
        sheet: sheet ?? this.sheet,
        borderWidth: borderWidth ?? this.borderWidth,
        density: density ?? this.density,
        surfaceStyle: surfaceStyle ?? this.surfaceStyle,
      );

  @override
  DesignVariant lerp(DesignVariant? other, double t) => other == null
      ? this
      : DesignVariant(
          name: t < 0.5 ? name : other.name,
          component: _l(component, other.component, t),
          card: _l(card, other.card, t),
          sheet: _l(sheet, other.sheet, t),
          borderWidth: _l(borderWidth, other.borderWidth, t),
          density: _l(density, other.density, t),
          surfaceStyle: t < 0.5 ? surfaceStyle : other.surfaceStyle,
        );

  static double _l(double a, double b, double t) => a + (b - a) * t;
}

// ── 4. Accès depuis un widget : aucune couleur ni valeur locale ──────────────
extension DesignContext on BuildContext {
  ColorScheme get scheme => Theme.of(this).colorScheme;
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
  DesignVariant get shape => Theme.of(this).extension<DesignVariant>()!;

  /// Espacement de l'échelle 4/8 mis à l'échelle par la densité de la variante, arrondi au multiple de 4.
  double gap(double base) => ((base * shape.density) / 4).round() * 4.0;
}

/// Surface « sans ombre » : fond + bordure selon la variante. Remplace tout `Card` / `Container` avec `boxShadow`.
class AppSurface extends StatelessWidget {
  const AppSurface({super.key, required this.child, this.padding, this.radius, this.onTap});
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final double? radius;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final s = context.scheme;
    final v = context.shape;
    final dark = s.brightness == Brightness.dark;
    final (fill, border) = switch (v.surfaceStyle) {
      SurfaceStyle.tonal => (s.surfaceContainer, s.outlineVariant),
      SurfaceStyle.outlined => (s.surface, s.outline),
      SurfaceStyle.filled => (s.surfaceContainerHigh, dark ? s.outlineVariant : s.surfaceContainerHigh),
    };
    final r = BorderRadius.circular(radius ?? v.card);
    return Material(
      color: fill,
      shape: RoundedRectangleBorder(borderRadius: r, side: BorderSide(color: border, width: v.borderWidth)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding ?? EdgeInsets.all(context.gap(16)), child: child),
      ),
    );
  }
}

// ── 5. Génération des thèmes : zéro ombre, formes de la variante ─────────────
Map<String, ThemeData> buildThemes(AppPalette p, DesignVariant v, {String? fontFamily}) => {
      'clair': buildTheme(p.light, v, fontFamily: fontFamily),
      'sombre': buildTheme(p.dark, v, fontFamily: fontFamily),
      'black': buildTheme(p.black, v, fontFamily: fontFamily),
    };

ThemeData buildTheme(ThemeColors c, DesignVariant v, {String? fontFamily}) {
  final s = c.scheme;
  final side = BorderSide(color: s.outlineVariant, width: v.borderWidth);
  final componentShape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(v.component));
  const noElevation = WidgetStatePropertyAll<double>(0);
  return ThemeData(
    useMaterial3: true,
    colorScheme: s,
    scaffoldBackgroundColor: s.surface,
    fontFamily: fontFamily,
    extensions: [c.extra, v],
    // Aucune ombre, nulle part.
    shadowColor: Colors.transparent,
    splashFactory: InkSparkle.splashFactory,
    appBarTheme: AppBarTheme(backgroundColor: s.surface, elevation: 0, scrolledUnderElevation: 0, shadowColor: Colors.transparent, surfaceTintColor: Colors.transparent),
    cardTheme: CardThemeData(color: s.surfaceContainer, elevation: 0, shadowColor: Colors.transparent, surfaceTintColor: Colors.transparent, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(v.card), side: side)),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: s.surfaceContainer,
      elevation: 0,
      shadowColor: Colors.transparent,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(v.sheet)), side: side),
    ),
    dialogTheme: DialogThemeData(backgroundColor: s.surfaceContainerHigh, elevation: 0, shadowColor: Colors.transparent, surfaceTintColor: Colors.transparent, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(v.sheet), side: side)),
    navigationBarTheme: NavigationBarThemeData(backgroundColor: s.surface, elevation: 0, shadowColor: Colors.transparent, surfaceTintColor: Colors.transparent, indicatorColor: s.primaryContainer),
    popupMenuTheme: PopupMenuThemeData(color: s.surfaceContainerHigh, elevation: 0, shadowColor: Colors.transparent, surfaceTintColor: Colors.transparent, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(v.card), side: side)),
    menuTheme: MenuThemeData(style: MenuStyle(elevation: noElevation, shadowColor: const WidgetStatePropertyAll(Colors.transparent), surfaceTintColor: const WidgetStatePropertyAll(Colors.transparent))),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(elevation: 0, focusElevation: 0, hoverElevation: 0, highlightElevation: 0, disabledElevation: 0),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(elevation: 0, shadowColor: Colors.transparent, minimumSize: const Size.fromHeight(48), shape: componentShape)),
    elevatedButtonTheme: ElevatedButtonThemeData(style: ElevatedButton.styleFrom(elevation: 0, shadowColor: Colors.transparent, minimumSize: const Size.fromHeight(48), shape: componentShape)),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), shape: componentShape, side: BorderSide(color: s.outline, width: v.borderWidth))),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(shape: componentShape)),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: s.surfaceContainer,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(v.component), borderSide: BorderSide(color: s.outline, width: v.borderWidth)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(v.component), borderSide: BorderSide(color: s.outline, width: v.borderWidth)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(v.component), borderSide: BorderSide(color: s.primary, width: v.borderWidth * 2)),
    ),
    dividerTheme: DividerThemeData(color: s.outlineVariant, thickness: v.borderWidth, space: v.borderWidth),
  );
}
