import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Une étiquette. La couleur double le mot et l'icône, elle ne les remplace pas.
class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, required this.ink, required this.fill, this.icon});
  final String text;
  final Color ink, fill;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
    decoration: BoxDecoration(color: fill, borderRadius: BorderRadius.circular(99)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[Icon(icon, size: 15, color: ink), const SizedBox(width: 5)],
        Flexible(
          child: Text(text, style: context.text.labelSmall?.copyWith(color: ink)),
        ),
      ],
    ),
  );
}

class StatusTag extends StatelessWidget {
  const StatusTag(this.status, {super.key});
  final OrderStatus status;

  @override
  Widget build(BuildContext context) {
    final (text, icon) = labelOf(status);
    final c = context.colors;
    final (ink, fill) = switch (status) {
      OrderStatus.placed => (c.clay, c.claySoft),
      OrderStatus.preparing ||
      OrderStatus.onTheWay => (context.scheme.onPrimaryContainer, context.scheme.primaryContainer),
      OrderStatus.ready || OrderStatus.delivered => (c.leaf, c.leafSoft),
      OrderStatus.refused => (context.scheme.error, c.errorSoft),
      OrderStatus.cancelled || OrderStatus.returned => (context.scheme.onSurfaceVariant, c.muted),
    };
    return Tag(text, ink: ink, fill: fill, icon: icon);
  }

  static (String, IconData) labelOf(OrderStatus status) => switch (status) {
    OrderStatus.placed => ('Envoyée', IconsaxPlusLinear.timer_1),
    OrderStatus.preparing => ('En préparation', IconsaxPlusLinear.reserve),
    OrderStatus.ready => ('Prête', IconsaxPlusLinear.box_tick),
    OrderStatus.onTheWay => ('En route', IconsaxPlusLinear.routing),
    OrderStatus.delivered => ('Remise', IconsaxPlusLinear.tick_circle),
    OrderStatus.refused => ('Refusée', IconsaxPlusLinear.close_circle),
    OrderStatus.cancelled => ('Annulée', IconsaxPlusLinear.close_circle),
    OrderStatus.returned => ('Repartie', IconsaxPlusLinear.undo),
  };
}

/// Un bord en pointillés : rien de réel ici.
class DemoTag extends StatelessWidget {
  const DemoTag({super.key, this.text = 'Démo', this.color});
  final String text;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final ink = color ?? context.scheme.onSurfaceVariant;
    return CustomPaint(
      painter: _Dashes(ink),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        child: Text(text, style: context.text.labelSmall?.copyWith(color: ink, fontSize: 12)),
      ),
    );
  }
}

class _Dashes extends CustomPainter {
  const _Dashes(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final outline = Path()
      ..addRRect(
        RRect.fromRectAndRadius((Offset.zero & size).deflate(0.5), Radius.circular(size.height / 2)),
      );
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..color = color;
    for (final metric in outline.computeMetrics()) {
      for (var at = 0.0; at < metric.length; at += 6) {
        canvas.drawPath(metric.extractPath(at, at + 3.4), pen);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color;
}
