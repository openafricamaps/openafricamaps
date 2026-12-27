import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:oam_delivery/utils/config.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Une cuvette vue de dessus : l'illustration d'un produit, ou sa photo, sous le même bord.
class MotifBasin extends StatelessWidget {
  const MotifBasin(this.motif, {super.key, required this.size, this.photo, this.dim = false});
  final String motif;
  final String? photo;
  final double size;
  final bool dim;

  @override
  Widget build(BuildContext context) {
    final drawing = SvgPicture.asset(
      'assets/motifs/$motif.svg',
      width: size,
      height: size,
      excludeFromSemantics: true,
    );
    final basin = photo == null
        ? drawing
        : Container(
            width: size,
            height: size,
            padding: EdgeInsets.all(size * 0.035),
            decoration: BoxDecoration(color: context.colors.rim, shape: BoxShape.circle),
            child: Container(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: context.scheme.surfaceContainer, width: 2),
              ),
              clipBehavior: Clip.antiAlias,
              child: Image.network(
                '${Config.apiUrl}$photo',
                fit: BoxFit.cover,
                excludeFromSemantics: true,
                cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round(),
                errorBuilder: (_, _, _) => drawing,
              ),
            ),
          );
    return SizedBox.square(
      dimension: size,
      child: dim ? Opacity(opacity: 0.45, child: basin) : basin,
    );
  }
}

/// Une cuvette dont le bord se remplit : la cuisson, une offre qui s'éteint.
class RimProgress extends StatelessWidget {
  const RimProgress({
    super.key,
    required this.share,
    required this.size,
    this.color,
    this.child,
    this.label,
    this.fill,
  });

  /// De 0 à 1.
  final double share;
  final double size;
  final Color? color, fill;
  final Widget? child;
  final String? label;

  @override
  Widget build(BuildContext context) => Semantics(
    label: label,
    value: label == null ? null : '${(share.clamp(0, 1) * 100).round()} %',
    child: SizedBox.square(
      dimension: size,
      child: TweenAnimationBuilder<double>(
        tween: Tween(end: share.clamp(0, 1)),
        duration: Motion.of(context, Motion.fill),
        curve: Motion.curve,
        builder: (context, value, child) => CustomPaint(
          painter: _Rim(
            share: value,
            color: color ?? context.colors.rim,
            track: context.colors.track,
            fill: fill ?? context.scheme.surfaceContainer,
            line: context.colors.line.withValues(alpha: 0.5),
          ),
          child: child,
        ),
        child: Center(child: child),
      ),
    ),
  );
}

class _Rim extends CustomPainter {
  const _Rim({
    required this.share,
    required this.color,
    required this.track,
    required this.fill,
    required this.line,
  });
  final double share;
  final Color color, track, fill, line;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final width = size.width * 0.085;
    final radius = size.width / 2 - width / 2;
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..color = track;
    canvas
      ..drawCircle(center, radius, Paint()..color = fill)
      ..drawCircle(center, radius, ring)
      ..drawCircle(
        center,
        radius - width * 1.1,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1
          ..color = line,
      );
    if (share <= 0) return;
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -pi / 2,
      2 * pi * share,
      false,
      ring
        ..color = color
        ..strokeCap = share < 1 ? StrokeCap.round : StrokeCap.butt,
    );
  }

  @override
  bool shouldRepaint(_Rim old) =>
      old.share != share || old.color != color || old.fill != fill || old.track != track;
}

/// Un chiffre dans sa cuvette : le code de remise, à lire et à dire.
class DigitBasin extends StatelessWidget {
  const DigitBasin(this.digit, {super.key, required this.size, this.active = false, this.wrong = false});

  /// Vide tant que le chiffre n'est pas donné.
  final String digit;
  final double size;
  final bool active, wrong;

  @override
  Widget build(BuildContext context) {
    final rim = wrong
        ? context.scheme.error
        : digit.isEmpty && !active
        ? context.colors.track
        : context.colors.rim;
    return AnimatedContainer(
      duration: Motion.of(context, Motion.quick),
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: context.scheme.surfaceContainer,
        border: Border.all(color: rim, width: size * 0.07),
      ),
      child: Text(
        digit,
        style: context.code(size * 0.56),
        textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15),
      ),
    );
  }
}
