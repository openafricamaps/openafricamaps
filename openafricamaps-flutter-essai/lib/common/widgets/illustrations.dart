// mobile-designer-v2 · illustrations.dart
// Lottie recolorié, icône Bulk SVG, coche qui se dessine (+ vibration), état vide animé.
// Dépendances : flutter_svg, lottie. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:lottie/lottie.dart';

import 'package:openafricamaps_mobile/utils/device/haptics.dart';

/// 1. Lottie : recoloré avec les couleurs du thème, figé si l'utilisateur a réduit les animations.
class ThemedLottie extends StatelessWidget {
  const ThemedLottie(this.asset, {super.key, this.size = 160, this.repeat = true, this.color});
  final String asset;
  final double size;
  final bool repeat;
  final Color? color; // couleur de remplacement (par défaut : accent du thème)

  @override
  Widget build(BuildContext context) {
    final tint = color ?? Theme.of(context).colorScheme.primary;
    final still = MediaQuery.disableAnimationsOf(context);
    return Lottie.asset(
      asset,
      width: size,
      height: size,
      animate: !still,           // « Réduire les animations » : image fixe (1re frame)
      repeat: repeat,
      // '**' = tous les calques : à restreindre (['Calque', '**']) si l'illustration a plusieurs couleurs voulues
      delegates: LottieDelegates(values: [ValueDelegate.color(const ['**'], value: tint)]),
      frameRate: FrameRate.max,
    );
  }
}

/// 2. Icône Iconsax « Bulk » / « TwoTone » (SVG officiels) pour les grands visuels (états vides, onboarding).
///    Les SVG Bulk contiennent une couche à 40 % d'opacité : `BlendMode.srcIn` garde cette transparence,
///    donc UNE seule couleur donne l'effet deux tons, dans les trois thèmes.
class BulkIcon extends StatelessWidget {
  const BulkIcon(this.asset, {super.key, this.size = 64, this.color});
  final String asset; // ex. 'assets/icons/bulk/gallery-slash.svg'
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) => SvgPicture.asset(
        asset,
        width: size,
        height: size,
        colorFilter: ColorFilter.mode(color ?? Theme.of(context).colorScheme.primary, BlendMode.srcIn),
      );
}

/// 3. Coche qui se dessine (succès) : un CustomPainter, aucune dépendance, 400 ms.
class DrawCheck extends StatefulWidget {
  const DrawCheck({super.key, this.size = 72, this.color, this.onDone, this.haptic = true});
  final double size;
  final Color? color;
  final VoidCallback? onDone;
  final bool haptic; // vibration de succès quand la coche est terminée (1 fois)

  @override
  State<DrawCheck> createState() => _DrawCheckState();
}

class _DrawCheckState extends State<DrawCheck> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 450));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_c.status == AnimationStatus.dismissed) {
      if (MediaQuery.disableAnimationsOf(context)) {
        _c.value = 1;
        widget.onDone?.call();
      } else {
        _c.forward().whenComplete(() {
          if (widget.haptic) Haptics.success();
          widget.onDone?.call();
        });
      }
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? Theme.of(context).colorScheme.primary;
    return Semantics(
      label: 'Succès',
      child: RepaintBoundary(
        child: CustomPaint(
          size: Size.square(widget.size),
          painter: _CheckPainter(CurvedAnimation(parent: _c, curve: Curves.easeOutCubic), color),
        ),
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  _CheckPainter(this.anim, this.color) : super(repaint: anim);
  final Animation<double> anim;
  final Color color;

  @override
  void paint(Canvas canvas, Size s) {
    final stroke = s.width / 12;
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    // 1re moitié : le cercle ; 2e moitié : la coche
    final circleT = (anim.value * 2).clamp(0.0, 1.0);
    final checkT = (anim.value * 2 - 1).clamp(0.0, 1.0);
    final rect = Offset(stroke / 2, stroke / 2) & Size(s.width - stroke, s.height - stroke);
    canvas.drawArc(rect, -1.5708, 6.28318 * circleT, false, paint);
    final path = Path()
      ..moveTo(s.width * 0.28, s.height * 0.52)
      ..lineTo(s.width * 0.44, s.height * 0.67)
      ..lineTo(s.width * 0.72, s.height * 0.36);
    for (final m in path.computeMetrics()) {
      canvas.drawPath(m.extractPath(0, m.length * checkT), paint);
    }
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.color != color;
}

/// 4. Un état vide vivant : visuel Bulk + léger flottement (±4 px, 3 s) + texte + action.
class EmptyState extends StatefulWidget {
  const EmptyState({super.key, required this.visual, required this.title, required this.message, this.action});
  final Widget visual;
  final String title, message;
  final Widget? action;

  @override
  State<EmptyState> createState() => _EmptyStateState();
}

class _EmptyStateState extends State<EmptyState> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 3));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          AnimatedBuilder(
            animation: _c,
            builder: (_, child) => Transform.translate(offset: Offset(0, -4 + 8 * Curves.easeInOutSine.transform(_c.value)), child: child),
            child: widget.visual,
          ),
          const SizedBox(height: 24),
          Text(widget.title, style: text.titleLarge, textAlign: TextAlign.center),
          const SizedBox(height: 8),
          Text(widget.message, style: text.bodyMedium, textAlign: TextAlign.center),
          if (widget.action != null) ...[const SizedBox(height: 24), widget.action!],
        ]),
      ),
    );
  }
}
