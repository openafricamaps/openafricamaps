import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:openafricamaps/openafricamaps.dart';

/// Flèche pliée du côté où tourner. Iconsax n'en a pas : elle est dessinée ici.
class ManeuverArrow extends StatelessWidget {
  const ManeuverArrow({
    super.key,
    required this.type,
    required this.modifier,
    required this.color,
    this.size = 48,
  });

  final ManeuverType? type;
  final ManeuverModifier? modifier;
  final Color color;
  final double size;

  /// Angle du virage en degrés, positif vers la droite.
  static double angleOf(ManeuverModifier? modifier) => switch (modifier) {
    ManeuverModifier.slightLeft => -40,
    ManeuverModifier.left => -90,
    ManeuverModifier.sharpLeft => -135,
    ManeuverModifier.slightRight => 40,
    ManeuverModifier.right => 90,
    ManeuverModifier.sharpRight => 135,
    ManeuverModifier.uturn => 180,
    ManeuverModifier.straight || null => 0,
  };

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: CustomPaint(
      size: Size.square(size),
      painter: _ArrowPainter(
        angle: angleOf(modifier) * math.pi / 180,
        color: color,
        roundabout: type == ManeuverType.roundabout,
        arrival: type == ManeuverType.arrive,
      ),
    ),
  );
}

class _ArrowPainter extends CustomPainter {
  const _ArrowPainter({
    required this.angle,
    required this.color,
    required this.roundabout,
    required this.arrival,
  });

  final double angle;
  final Color color;
  final bool roundabout;
  final bool arrival;

  @override
  void paint(Canvas canvas, Size size) {
    final u = size.width / 24;
    final stroke = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6 * u
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    if (arrival) {
      canvas.drawCircle(Offset(12 * u, 12 * u), 8 * u, stroke);
      canvas.drawCircle(Offset(12 * u, 12 * u), 3 * u, Paint()..color = color);
      return;
    }
    if (angle == math.pi) {
      final path = Path()
        ..moveTo(17 * u, 21 * u)
        ..lineTo(17 * u, 9 * u)
        ..arcToPoint(Offset(7 * u, 9 * u), radius: Radius.circular(5 * u), clockwise: false)
        ..lineTo(7 * u, 16 * u);
      canvas.drawPath(path, stroke);
      _head(canvas, Offset(7 * u, 17 * u), math.pi, u, stroke);
      return;
    }

    // Le coin glisse du côté opposé au virage, pour garder la flèche centrée.
    final side = angle == 0 ? 0.0 : -angle.sign * math.sin(angle.abs()).clamp(0.4, 1.0) * 4;
    final corner = Offset((12 + side) * u, (angle == 0 ? 12 : 11 + 2 * math.cos(angle)) * u);
    final direction = Offset(math.sin(angle), -math.cos(angle));
    final tip = corner + direction * (angle == 0 ? 9 : 10) * u;
    final radius = roundabout ? 4.0 * u : 0.0;
    canvas.drawLine(Offset(corner.dx, 21.5 * u), corner + Offset(0, radius), stroke);
    if (roundabout) canvas.drawCircle(corner, radius, stroke);
    canvas.drawLine(corner + direction * radius, tip, stroke);
    _head(canvas, tip, angle, u, stroke);
  }

  void _head(Canvas canvas, Offset tip, double angle, double u, Paint stroke) {
    Offset back(double turn) => tip + Offset(math.sin(angle + turn), -math.cos(angle + turn)) * 5 * u;
    final path = Path()
      ..moveTo(back(2.4).dx, back(2.4).dy)
      ..lineTo(tip.dx, tip.dy)
      ..lineTo(back(-2.4).dx, back(-2.4).dy);
    canvas.drawPath(path, stroke);
  }

  @override
  bool shouldRepaint(_ArrowPainter old) =>
      old.angle != angle || old.color != color || old.roundabout != roundabout || old.arrival != arrival;
}
