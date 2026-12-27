// Le seul fichier qui contient des valeurs de couleur, de rayon et de police.
// Les mêmes teintes que la console : voir design/DESIGN.md.
import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';

/// Les rôles que `ColorScheme` ne connaît pas.
@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.plate,
    required this.plateDeep,
    required this.onPlate,
    required this.plateLine,
    required this.rim,
    required this.line,
    required this.leaf,
    required this.onLeaf,
    required this.leafSoft,
    required this.clay,
    required this.claySoft,
    required this.errorSoft,
    required this.muted,
    required this.track,
  });

  /// La plaque émaillée : l'en-tête, les annonces de la route.
  final Color plate, plateDeep, onPlate, plateLine;

  /// Le bord d'une cuvette, et le filet peint à l'intérieur.
  final Color rim, line;

  /// Feuille : c'est prêt, c'est ouvert, le livreur. Argile : ça attend.
  final Color leaf, onLeaf, leafSoft, clay, claySoft, errorSoft;
  final Color muted, track;

  @override
  AppColors copyWith() => this;

  @override
  AppColors lerp(AppColors? other, double t) => t < 0.5 || other == null ? this : other;
}

/// Formes : une plaque, une cuvette, une étiquette.
abstract final class Shape {
  static const control = 12.0;
  static const card = 18.0;
  static const plate = 22.0;
  static const sheet = 26.0;

  /// Distance du liseré au bord.
  static const inset = 5.0;
  static const page = 18.0;
}

extension DesignContext on BuildContext {
  ColorScheme get scheme => Theme.of(this).colorScheme;
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
  TextTheme get text => Theme.of(this).textTheme;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;

  /// Une enseigne peinte : large et grasse.
  TextStyle sign(double size, {Color? color}) => TextStyle(
    fontSize: size,
    height: 1.12,
    letterSpacing: -0.012 * size,
    fontWeight: FontWeight.w700,
    fontVariations: const [FontVariation('wdth', 118), FontVariation('wght', 700)],
    color: color ?? scheme.onSurface,
  );

  /// Un numéro de commande, un prix, une distance : étroit, haut, lisible de loin.
  TextStyle code(double size, {Color? color}) => TextStyle(
    fontSize: size,
    height: 1,
    fontWeight: FontWeight.w700,
    fontVariations: const [FontVariation('wdth', 78), FontVariation('wght', 700)],
    fontFeatures: const [FontFeature.tabularFigures()],
    color: color ?? scheme.onSurface,
  );
}

const _light = ColorScheme(
  brightness: Brightness.light,
  primary: Color(0xFF7A1240),
  onPrimary: Color(0xFFFFF8EE),
  primaryContainer: Color(0xFFF6E3E2),
  onPrimaryContainer: Color(0xFF6A0F37),
  secondary: Color(0xFF6D5059),
  onSecondary: Color(0xFFFFFDF8),
  error: Color(0xFFA8241C),
  onError: Color(0xFFFFF8EE),
  surface: Color(0xFFFAF2E8),
  onSurface: Color(0xFF2B0E1B),
  onSurfaceVariant: Color(0xFF6D5059),
  surfaceContainer: Color(0xFFFFFDF8),
  surfaceContainerHigh: Color(0xFFF3E7DA),
  outline: Color(0xFFA3897B),
  outlineVariant: Color(0xFFE6D5C6),
);
const _lightColors = AppColors(
  plate: Color(0xFF6A0F37),
  plateDeep: Color(0xFF520A2A),
  onPlate: Color(0xFFFFF3E6),
  plateLine: Color(0x6BFFF3E6),
  rim: Color(0xFF7A1240),
  line: Color(0xFFB5476F),
  leaf: Color(0xFF1F6B4A),
  onLeaf: Color(0xFFF6FFF8),
  leafSoft: Color(0xFFDCEBDC),
  clay: Color(0xFF94430F),
  claySoft: Color(0xFFF8E2CC),
  errorSoft: Color(0xFFFADFD9),
  muted: Color(0xFFF3E7DA),
  track: Color(0xFFEBDCCD),
);

const _dark = ColorScheme(
  brightness: Brightness.dark,
  primary: Color(0xFFF08BB0),
  onPrimary: Color(0xFF30061A),
  primaryContainer: Color(0xFF46192F),
  onPrimaryContainer: Color(0xFFFFD3E0),
  secondary: Color(0xFFC9A9B2),
  onSecondary: Color(0xFF27101A),
  error: Color(0xFFFF9D8F),
  onError: Color(0xFF3B0A06),
  surface: Color(0xFF1A0911),
  onSurface: Color(0xFFF8E9E3),
  onSurfaceVariant: Color(0xFFC9A9B2),
  surfaceContainer: Color(0xFF27101A),
  surfaceContainerHigh: Color(0xFF331826),
  outline: Color(0xFF8A6170),
  outlineVariant: Color(0xFF45212F),
);
const _darkColors = AppColors(
  plate: Color(0xFF4B0A27),
  plateDeep: Color(0xFF38071D),
  onPlate: Color(0xFFFFEADD),
  plateLine: Color(0x80E88BAD),
  rim: Color(0xFFC14A78),
  line: Color(0xFFE88BAD),
  leaf: Color(0xFF7FCF9F),
  onLeaf: Color(0xFF06231A),
  leafSoft: Color(0xFF17382A),
  clay: Color(0xFFF0AB72),
  claySoft: Color(0xFF44250F),
  errorSoft: Color(0xFF4D1814),
  muted: Color(0xFF331826),
  track: Color(0xFF45212F),
);

/// Pour les écrans OLED et les batteries fatiguées.
final _black = _dark.copyWith(
  surface: const Color(0xFF000000),
  surfaceContainer: const Color(0xFF170910),
  surfaceContainerHigh: const Color(0xFF240F19),
  outlineVariant: const Color(0xFF351A25),
);

enum AppTheme { system, light, dark, black }

ThemeData themeOf(AppTheme theme) => switch (theme) {
  AppTheme.dark => _build(_dark, _darkColors),
  AppTheme.black => _build(_black, _darkColors),
  _ => _build(_light, _lightColors),
};

ThemeData _build(ColorScheme s, AppColors c) {
  TextStyle body(double size, FontWeight weight, [double height = 1.4]) => TextStyle(
    fontFamily: 'Anek',
    fontFamilyFallback: const ['AnekExt'],
    fontSize: size,
    height: height,
    fontWeight: weight,
    fontFeatures: const [FontFeature.tabularFigures()],
    color: s.onSurface,
  );
  const none = WidgetStatePropertyAll<double>(0);
  final control = RoundedRectangleBorder(borderRadius: BorderRadius.circular(Shape.control));
  OutlineInputBorder field(Color color, [double width = 1]) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(Shape.control),
    borderSide: BorderSide(color: color, width: width),
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: s,
    scaffoldBackgroundColor: s.surface,
    fontFamily: 'Anek',
    fontFamilyFallback: const ['AnekExt'],
    extensions: [c],
    shadowColor: Colors.transparent,
    splashFactory: InkSparkle.splashFactory,
    textTheme: TextTheme(
      bodyLarge: body(17, FontWeight.w400),
      bodyMedium: body(15.5, FontWeight.w400),
      bodySmall: body(14, FontWeight.w400),
      titleLarge: body(19, FontWeight.w600, 1.25),
      titleMedium: body(17, FontWeight.w600, 1.25),
      titleSmall: body(15.5, FontWeight.w600, 1.25),
      labelLarge: body(16.5, FontWeight.w600, 1.2),
      labelMedium: body(14, FontWeight.w600, 1.2),
      labelSmall: body(12.5, FontWeight.w600, 1.2),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: s.surface,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(Shape.sheet)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: s.surfaceContainer,
      elevation: 0,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Shape.sheet)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: c.plate,
      contentTextStyle: body(15.5, FontWeight.w500).copyWith(color: c.onPlate),
      actionTextColor: c.onPlate,
      behavior: SnackBarBehavior.floating,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Shape.control)),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        elevation: 0,
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        foregroundColor: s.onSurface,
        backgroundColor: s.surfaceContainer,
        shape: control,
        side: BorderSide(color: s.outline),
        textStyle: body(16, FontWeight.w600, 1.2),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        elevation: 0,
        minimumSize: const Size(48, 48),
        foregroundColor: s.primary,
        shape: control,
        textStyle: body(16, FontWeight.w600, 1.2),
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(minimumSize: const Size(48, 48), elevation: 0),
    ),
    menuTheme: const MenuThemeData(style: MenuStyle(elevation: none)),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: s.surfaceContainer,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      hintStyle: body(16, FontWeight.w400).copyWith(color: s.onSurfaceVariant),
      errorStyle: body(14, FontWeight.w500).copyWith(color: s.error),
      errorMaxLines: 3,
      border: field(s.outline),
      enabledBorder: field(s.outline),
      focusedBorder: field(s.primary, 2),
      errorBorder: field(s.error),
      focusedErrorBorder: field(s.error, 2),
    ),
    dividerTheme: DividerThemeData(color: s.outlineVariant, thickness: 1, space: 1),
    switchTheme: SwitchThemeData(
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      trackColor: WidgetStateProperty.resolveWith(
        (states) => states.contains(WidgetState.selected) ? c.leaf : s.outline,
      ),
      thumbColor: WidgetStatePropertyAll(s.surfaceContainer),
    ),
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      },
    ),
  );
}
