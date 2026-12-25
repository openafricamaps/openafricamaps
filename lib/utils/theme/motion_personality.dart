// mobile-designer-v2 · motion_personality.dart
// Personnalité du mouvement (7 jeux de valeurs), MotionTheme, « Réduire les animations ».
// Dépendances : aucune. Emplacement dans le kit : lib/utils/theme/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/material.dart';

/// Personnalité du mouvement : un jeu de valeurs cohérent pour TOUTE l'app.
@immutable
class MotionTheme extends ThemeExtension<MotionTheme> {
  const MotionTheme({
    required this.name,
    required this.fast,
    required this.normal,
    required this.complex,
    required this.stagger,
    required this.travel,
    required this.enter,
    required this.exit,
    required this.move,
    required this.spring,
    required this.popScale,
  });

  final String name;
  final Duration fast;     // appui, toggle
  final Duration normal;   // transition standard
  final Duration complex;  // carte → détail, écran complet
  final Duration stagger;  // décalage entre éléments d'une cascade
  final double travel;     // glissement d'apparition (px)
  final Curve enter;       // éléments qui arrivent (décélère)
  final Curve exit;        // éléments qui partent (accélère)
  final Curve move;        // déplacements à l'écran
  final SpringDescription spring; // objets « physiques »
  final double popScale;   // pic d'échelle des « pop » (1.0 = pas de rebond)

  /// Version « Réduire les animations » : fondus courts, aucun déplacement ni rebond.
  MotionTheme get reduced => MotionTheme(
        name: '$name (réduit)',
        fast: const Duration(milliseconds: 60),
        normal: const Duration(milliseconds: 120),
        complex: const Duration(milliseconds: 150),
        stagger: Duration.zero,
        travel: 0,
        enter: Curves.easeOut,
        exit: Curves.easeIn,
        move: Curves.easeInOut,
        spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 400, ratio: 1),
        popScale: 1,
      );

  // --- Les 7 personnalités (valeurs de la règle maison, à ajuster au brief) -------------

  /// Santé, méditation, bien-être, lecture : douce, sans rebond.
  static final calm = MotionTheme(
    name: 'calme', fast: _ms(150), normal: _ms(350), complex: _ms(500), stagger: _ms(80), travel: 8,
    enter: const Cubic(0.2, 0, 0, 1), exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 120, ratio: 1), popScale: 1,
  );

  /// Banque, assurance, finance, sécurité : nette, précise, rassurante.
  static final precise = MotionTheme(
    name: 'précise', fast: _ms(120), normal: _ms(280), complex: _ms(400), stagger: _ms(50), travel: 8,
    enter: Curves.easeOutCubic, exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 260, ratio: 1), popScale: 1,
  );

  /// Réseaux sociaux, sport, rencontres : vive, rebond léger.
  static final energetic = MotionTheme(
    name: 'énergique', fast: _ms(100), normal: _ms(240), complex: _ms(380), stagger: _ms(50), travel: 16,
    enter: Curves.easeOutCubic, exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 260, ratio: 0.7), popScale: 1.25,
  );

  /// Jeux, enfants, apprentissage, mascotte : rebonds marqués, célébrations.
  static final playful = MotionTheme(
    name: 'ludique', fast: _ms(120), normal: _ms(300), complex: _ms(450), stagger: _ms(70), travel: 20,
    enter: Curves.easeOutBack, exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 220, ratio: 0.55), popScale: 1.35,
  );

  /// Luxe, mode, médias éditoriaux, voyage : lente, ample, parallaxe.
  static final premium = MotionTheme(
    name: 'premium', fast: _ms(180), normal: _ms(450), complex: _ms(600), stagger: _ms(100), travel: 24,
    enter: const Cubic(0.16, 1, 0.3, 1), exit: Curves.easeInCubic, move: const Cubic(0.65, 0, 0.35, 1),
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 90, ratio: 1), popScale: 1,
  );

  /// Productivité, outils, notes, admin : quasi instantanée, purement fonctionnelle.
  static final utility = MotionTheme(
    name: 'utilitaire', fast: _ms(80), normal: _ms(180), complex: _ms(260), stagger: _ms(30), travel: 6,
    enter: Curves.easeOutCubic, exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 400, ratio: 1), popScale: 1,
  );

  /// Musique, vidéo, podcasts : fluide, ressort moyen, transitions de pochette.
  static final media = MotionTheme(
    name: 'média', fast: _ms(150), normal: _ms(320), complex: _ms(500), stagger: _ms(60), travel: 12,
    enter: Curves.easeOutCubic, exit: Curves.easeInCubic, move: Curves.easeInOutCubic,
    spring: SpringDescription.withDampingRatio(mass: 1, stiffness: 200, ratio: 0.8), popScale: 1.15,
  );

  static Duration _ms(int v) => Duration(milliseconds: v);

  /// Accès depuis n'importe quel widget. Applique automatiquement « Réduire les animations ».
  static MotionTheme of(BuildContext context) {
    final m = Theme.of(context).extension<MotionTheme>() ?? MotionTheme.precise;
    return MediaQuery.disableAnimationsOf(context) ? m.reduced : m;
  }

  @override
  MotionTheme copyWith({Duration? fast, Duration? normal, Duration? complex, Duration? stagger, double? travel, double? popScale}) =>
      MotionTheme(
        name: name, fast: fast ?? this.fast, normal: normal ?? this.normal, complex: complex ?? this.complex,
        stagger: stagger ?? this.stagger, travel: travel ?? this.travel, enter: enter, exit: exit, move: move,
        spring: spring, popScale: popScale ?? this.popScale,
      );

  @override
  MotionTheme lerp(ThemeExtension<MotionTheme>? other, double t) => t < 0.5 ? this : (other as MotionTheme? ?? this);
}

// Branchement : une seule ligne dans le thème.
ThemeData withMotion(ThemeData base, MotionTheme motion) => base.copyWith(extensions: [...base.extensions.values, motion]);

// Utilisation dans un widget :
class PopOnChange extends StatelessWidget {
  const PopOnChange({super.key, required this.value, required this.child});
  final Object value;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final m = MotionTheme.of(context);
    return TweenAnimationBuilder<double>(
      key: ValueKey(value),
      tween: Tween(begin: m.popScale, end: 1),
      duration: m.normal,
      curve: Curves.easeOutBack,
      builder: (_, s, child) => Transform.scale(scale: s, child: child),
      child: child,
    );
  }
}
