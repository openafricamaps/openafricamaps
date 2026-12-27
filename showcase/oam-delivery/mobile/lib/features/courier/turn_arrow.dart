import 'dart:math';

import 'package:flutter/material.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:openafricamaps/openafricamaps.dart';

/// L'annonce d'un virage, dessinée : la route d'où l'on vient, celle où l'on va.
class TurnArrow extends StatelessWidget {
  const TurnArrow(this.maneuver, {super.key, this.size = 76, this.color});
  final RouteManeuver? maneuver;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size.square(size),
    painter: _Turn(
      type: maneuver?.type ?? ManeuverType.continueOn,
      degrees: _angle(maneuver?.modifier),
      exit: maneuver?.exit,
      color: color ?? context.colors.onPlate,
      faint: (color ?? context.colors.onPlate).withValues(alpha: 0.35),
      number: context.code(size * 0.28, color: color ?? context.colors.onPlate),
    ),
  );

  static double _angle(ManeuverModifier? modifier) => switch (modifier) {
    ManeuverModifier.slightLeft => -40,
    ManeuverModifier.left => -90,
    ManeuverModifier.sharpLeft => -135,
    ManeuverModifier.slightRight => 40,
    ManeuverModifier.right => 90,
    ManeuverModifier.sharpRight => 135,
    ManeuverModifier.uturn => 180,
    ManeuverModifier.straight || null => 0,
  };
}

class _Turn extends CustomPainter {
  const _Turn({
    required this.type,
    required this.degrees,
    required this.exit,
    required this.color,
    required this.faint,
    required this.number,
  });
  final ManeuverType type;
  final double degrees;
  final int? exit;
  final Color color, faint;
  final TextStyle number;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 12
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round
      ..color = color;
    if (type == ManeuverType.arrive) {
      canvas
        ..drawCircle(const Offset(50, 46), 28, pen)
        ..drawCircle(const Offset(50, 46), 10, Paint()..color = color)
        ..drawLine(const Offset(50, 86), const Offset(50, 92), pen);
      return;
    }
    if (type == ManeuverType.roundabout) return _roundabout(canvas, pen);
    if (degrees == 180) {
      final path = Path()
        ..moveTo(66, 90)
        ..lineTo(66, 40)
        ..arcToPoint(const Offset(34, 40), radius: const Radius.circular(16), clockwise: false)
        ..lineTo(34, 62);
      canvas.drawPath(path, pen);
      return _head(canvas, const Offset(34, 74), 180);
    }
    // D'où l'on vient, puis un coude vers la sortie.
    const center = Offset(50, 52);
    final turn = degrees * pi / 180;
    final way = Offset(sin(turn), -cos(turn));
    final end = center + way * 26;
    final path = Path()
      ..moveTo(50, 92)
      ..lineTo(50, 64)
      ..quadraticBezierTo(center.dx, center.dy, center.dx + way.dx * 12, center.dy + way.dy * 12)
      ..lineTo(end.dx, end.dy);
    if (degrees != 0) {
      canvas.drawLine(const Offset(50, 52), const Offset(50, 22), pen..color = faint);
      pen.color = color;
    }
    canvas.drawPath(path, pen);
    _head(canvas, center + way * 38, degrees);
  }

  void _roundabout(Canvas canvas, Paint pen) {
    const center = Offset(50, 46);
    pen.strokeWidth = 9;
    canvas
      ..drawCircle(center, 24, pen..color = faint)
      ..drawLine(const Offset(50, 94), const Offset(50, 74), pen..color = color);
    // On tourne à droite dans un giratoire : l'arc va de l'entrée à la sortie.
    final turn = degrees * pi / 180;
    final way = Offset(sin(turn), -cos(turn));
    final sweep = (180 - degrees) % 360 * pi / 180;
    canvas
      ..drawArc(
        Rect.fromCircle(center: center, radius: 24),
        pi / 2,
        -(sweep == 0 ? 2 * pi : sweep),
        false,
        pen,
      )
      ..drawLine(center + way * 24, center + way * 34, pen);
    _head(canvas, center + way * 44, degrees, 0.8);
    if (exit == null) return;
    final text = TextPainter(
      text: TextSpan(text: '$exit', style: number.copyWith(fontSize: 26)),
      textDirection: TextDirection.ltr,
    )..layout();
    text.paint(canvas, center - Offset(text.width / 2, text.height / 2));
    text.dispose();
  }

  void _head(Canvas canvas, Offset tip, double degrees, [double scale = 1]) {
    canvas
      ..save()
      ..translate(tip.dx, tip.dy)
      ..rotate(degrees * pi / 180)
      ..scale(scale);
    final head = Path()
      ..moveTo(0, -4)
      ..lineTo(19, 20)
      ..lineTo(-19, 20)
      ..close();
    canvas
      ..drawPath(
        head,
        Paint()
          ..color = color
          ..style = PaintingStyle.fill,
      )
      ..drawPath(
        head,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 5
          ..strokeJoin = StrokeJoin.round,
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_Turn old) =>
      old.type != type || old.degrees != degrees || old.exit != exit || old.color != color;
}
