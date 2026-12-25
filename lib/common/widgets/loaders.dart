// mobile-designer-v2 · loaders.dart
// Chargements : LoadingSwitcher, skeleton, égaliseur, points de frappe, cercle qui respire, anneau, image en fondu.
// Dépendances : iconsax_plus. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Règle d'affichage : ne montre le chargement qu'après 150 ms (évite le flash)
//    et, une fois affiché, garde-le au moins 450 ms (évite le clignotement).
// ─────────────────────────────────────────────────────────────────────────────
class LoadingSwitcher extends StatefulWidget {
  const LoadingSwitcher({
    super.key,
    required this.loading,
    required this.loader,
    required this.content,
    this.showAfter = const Duration(milliseconds: 150),
    this.minShow = const Duration(milliseconds: 450),
  });

  final bool loading;
  final Widget loader;
  final Widget content;
  final Duration showAfter, minShow;

  @override
  State<LoadingSwitcher> createState() => _LoadingSwitcherState();
}

class _LoadingSwitcherState extends State<LoadingSwitcher> {
  bool _showLoader = false;   // le chargement est visible
  bool _minElapsed = false;   // il est visible depuis assez longtemps
  bool _pendingHide = false;  // le contenu est prêt mais on attend la fin de la durée minimale
  Timer? _showTimer, _minTimer;

  @override
  void initState() {
    super.initState();
    if (widget.loading) _scheduleShow();
  }

  @override
  void didUpdateWidget(LoadingSwitcher old) {
    super.didUpdateWidget(old);
    if (widget.loading && !old.loading) _scheduleShow();
    if (!widget.loading && old.loading) _scheduleHide();
  }

  void _scheduleShow() {
    _pendingHide = false;
    _showTimer?.cancel();
    _showTimer = Timer(widget.showAfter, () {
      if (!mounted) return;
      setState(() {
        _showLoader = true;
        _minElapsed = false;
      });
      _minTimer?.cancel();
      _minTimer = Timer(widget.minShow, () {
        _minElapsed = true;
        if (_pendingHide && mounted) {
          setState(() {
            _showLoader = false;
            _pendingHide = false;
          });
        }
      });
    });
  }

  void _scheduleHide() {
    _showTimer?.cancel();
    if (!_showLoader) return; // le chargement n'a jamais été montré : le contenu s'affiche tout de suite
    if (_minElapsed) {
      setState(() => _showLoader = false);
    } else {
      _pendingHide = true; // on laisse finir la durée minimale
    }
  }

  @override
  void dispose() {
    _showTimer?.cancel();
    _minTimer?.cancel();
    super.dispose();
  }
  @override
  Widget build(BuildContext context) {
    final Widget child = _showLoader
        ? KeyedSubtree(key: const ValueKey('loader'), child: widget.loader)
        : widget.loading
            ? const SizedBox.shrink(key: ValueKey('wait'))
            : KeyedSubtree(key: const ValueKey('content'), child: widget.content);
    return AnimatedSwitcher(duration: const Duration(milliseconds: 250), child: child); // fondu croisé
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Skeleton aux couleurs du thème (clair / sombre / black), un seul contrôleur partagé.
// ─────────────────────────────────────────────────────────────────────────────
class SkeletonScope extends StatefulWidget {
  const SkeletonScope({super.key, required this.child});
  final Widget child;

  @override
  State<SkeletonScope> createState() => _SkeletonScopeState();
}

class _SkeletonScopeState extends State<SkeletonScope> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.stop(); // « Réduire les animations » : placeholders fixes
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _SkeletonAnimation(animation: _c, child: widget.child);
}

class _SkeletonAnimation extends InheritedWidget {
  const _SkeletonAnimation({required this.animation, required super.child});
  final Animation<double> animation;

  static Animation<double>? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<_SkeletonAnimation>()?.animation;

  @override
  bool updateShouldNotify(_SkeletonAnimation old) => animation != old.animation;
}

class _Slide extends GradientTransform {
  const _Slide(this.t);
  final double t;
  @override
  Matrix4? transform(Rect bounds, {TextDirection? textDirection}) =>
      Matrix4.translationValues(bounds.width * (t * 2 - 1), 0, 0);
}

/// Bloc gris animé. Donne-lui EXACTEMENT les dimensions du contenu final (sinon le contenu « saute »).
class SkeletonBox extends StatelessWidget {
  const SkeletonBox({super.key, this.width, this.height = 16, this.radius = 8, this.circle = false});
  final double? width;
  final double height;
  final double radius;
  final bool circle;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final base = scheme.surfaceContainerHigh;
    final highlight = Color.lerp(base, scheme.onSurface, 0.08)!;
    final anim = _SkeletonAnimation.maybeOf(context);
    final shape = circle ? BoxShape.circle : BoxShape.rectangle;
    final r = circle ? null : BorderRadius.circular(radius);

    if (anim == null || !anim.isAnimating) {
      return Container(width: width, height: height, decoration: BoxDecoration(color: base, shape: shape, borderRadius: r));
    }
    return AnimatedBuilder(
      animation: anim,
      builder: (_, _) => Container(
        width: width,
        height: height,
        decoration: BoxDecoration(
          shape: shape,
          borderRadius: r,
          gradient: LinearGradient(
            colors: [base, highlight, base],
            stops: const [0.35, 0.5, 0.65],
            transform: _Slide(anim.value),
          ),
        ),
      ),
    );
  }
}

/// Exemple : liste de lignes (avatar + 2 lignes de texte).
class SkeletonRows extends StatelessWidget {
  const SkeletonRows({super.key, this.count = 6});
  final int count;

  @override
  Widget build(BuildContext context) => SkeletonScope(
        child: Column(
          children: [
            for (var i = 0; i < count; i++)
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 24, vertical: 12),
                child: Row(children: [
                  SkeletonBox(width: 48, height: 48, circle: true),
                  SizedBox(width: 16),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      SkeletonBox(width: 160, height: 16),
                      SizedBox(height: 8),
                      SkeletonBox(height: 12),
                    ]),
                  ),
                ]),
              ),
          ],
        ),
      );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Musique / audio : égaliseur animé
// ─────────────────────────────────────────────────────────────────────────────
class EqualizerLoader extends StatefulWidget {
  const EqualizerLoader({super.key, this.bars = 4, this.size = 24, this.color});
  final int bars;
  final double size;
  final Color? color;

  @override
  State<EqualizerLoader> createState() => _EqualizerLoaderState();
}

class _EqualizerLoaderState extends State<EqualizerLoader> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.value = 0.3; // barres figées
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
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
      label: 'Chargement',
      child: RepaintBoundary(
        child: CustomPaint(size: Size.square(widget.size), painter: _EqualizerPainter(_c, widget.bars, color)),
      ),
    );
  }
}

class _EqualizerPainter extends CustomPainter {
  _EqualizerPainter(this.anim, this.bars, this.color) : super(repaint: anim);
  final Animation<double> anim;
  final int bars;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    final barW = size.width / (bars * 1.7);
    final gap = (size.width - barW * bars) / (bars - 1);
    for (var i = 0; i < bars; i++) {
      // vitesses entières différentes : la boucle reste parfaitement continue
      final wave = 0.5 + 0.5 * math.sin(2 * math.pi * anim.value * (1 + i % 2) + i * 1.3);
      final h = size.height * (0.25 + 0.75 * wave);
      final x = i * (barW + gap);
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(x, size.height - h, barW, h), Radius.circular(barW / 2)),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(_EqualizerPainter old) => old.color != color || old.bars != bars;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Chat / IA : points de frappe
// ─────────────────────────────────────────────────────────────────────────────
class TypingDots extends StatefulWidget {
  const TypingDots({super.key, this.color, this.dot = 8});
  final Color? color;
  final double dot;

  @override
  State<TypingDots> createState() => _TypingDotsState();
}

class _TypingDotsState extends State<TypingDots> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? Theme.of(context).colorScheme.onSurfaceVariant;
    return Semantics(
      label: 'En train d’écrire',
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < 3; i++)
          AnimatedBuilder(
            animation: _c,
            builder: (_, _) {
              final t = ((_c.value - i * 0.15) % 1.0);
              final lift = math.sin(math.pi * (t < 0.5 ? t * 2 : 0)); // 0..1 sur la première moitié du cycle
              return Container(
                margin: EdgeInsets.symmetric(horizontal: widget.dot * 0.3),
                transform: Matrix4.translationValues(0, -widget.dot * 0.6 * lift, 0),
                width: widget.dot,
                height: widget.dot,
                decoration: BoxDecoration(color: color.withValues(alpha: 0.5 + 0.5 * lift), shape: BoxShape.circle),
              );
            },
          ),
      ]),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Santé / méditation : cercle qui respire
// ─────────────────────────────────────────────────────────────────────────────
class BreathingCircle extends StatefulWidget {
  const BreathingCircle({super.key, this.size = 96, this.color});
  final double size;
  final Color? color;

  @override
  State<BreathingCircle> createState() => _BreathingCircleState();
}

class _BreathingCircleState extends State<BreathingCircle> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 4));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.value = 0.5;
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
    final color = widget.color ?? Theme.of(context).colorScheme.primary;
    final curve = CurvedAnimation(parent: _c, curve: Curves.easeInOutSine);
    return Semantics(
      label: 'Chargement',
      child: ScaleTransition(
        scale: Tween(begin: 0.8, end: 1.0).animate(curve),
        child: FadeTransition(
          opacity: Tween(begin: 0.5, end: 1.0).animate(curve),
          child: Container(
            width: widget.size,
            height: widget.size,
            decoration: BoxDecoration(shape: BoxShape.circle, color: color.withValues(alpha: 0.25), border: Border.all(color: color, width: 2)),
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Fitness / upload / téléchargement : anneau de progression déterminé
// ─────────────────────────────────────────────────────────────────────────────
class RingProgress extends StatelessWidget {
  const RingProgress({super.key, required this.value, this.size = 96, this.stroke = 8});
  final double value; // 0..1
  final double size, stroke;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dur = MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 400);
    return TweenAnimationBuilder<double>(
      tween: Tween(end: value.clamp(0, 1)),
      duration: dur,
      curve: Curves.easeOutCubic,
      builder: (_, v, _) => Semantics(
        label: 'Progression',
        value: '${(v * 100).round()} %',
        child: SizedBox.square(
          dimension: size,
          child: CustomPaint(
            painter: _RingPainter(v, stroke, scheme.surfaceContainerHigh, scheme.primary),
            child: Center(
              child: Text('${(v * 100).round()} %',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.v, this.stroke, this.track, this.fill);
  final double v, stroke;
  final Color track, fill;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset(stroke / 2, stroke / 2) & Size(size.width - stroke, size.height - stroke);
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(rect, 0, math.pi * 2, false, p..color = track);
    canvas.drawArc(rect, -math.pi / 2, math.pi * 2 * v, false, p..color = fill);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.v != v || old.track != track || old.fill != fill;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Photos : fondu à l'apparition (blur-up simplifié) + décodage à la bonne taille
// ─────────────────────────────────────────────────────────────────────────────
class FadeInNetworkImage extends StatelessWidget {
  const FadeInNetworkImage(this.url, {super.key, this.width, this.height, this.radius = 12});
  final String url;
  final double? width, height;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: ColoredBox(
        color: scheme.surfaceContainerHigh, // couleur de repli = même gris que le skeleton
        child: Image.network(
          url,
          width: width,
          height: height,
          fit: BoxFit.cover,
          cacheWidth: width == null ? null : (width! * dpr).round(),
          frameBuilder: (context, child, frame, sync) => sync
              ? child
              : AnimatedOpacity(opacity: frame == null ? 0 : 1, duration: const Duration(milliseconds: 300), curve: Curves.easeOut, child: child),
          errorBuilder: (_, _, _) => SizedBox(width: width, height: height, child: const Icon(IconsaxPlusLinear.gallery_slash)),
        ),
      ),
    );
  }
}
