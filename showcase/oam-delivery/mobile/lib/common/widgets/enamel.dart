import 'package:flutter/material.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Le liseré : le filet que le peintre passe à l'intérieur du bord.
class Liner extends CustomPainter {
  const Liner({required this.color, required this.radius, this.inset = Shape.inset, this.width = 1});
  final Color color;
  final double radius, inset, width;

  @override
  void paint(Canvas canvas, Size size) {
    final box = (Offset.zero & size).deflate(inset);
    if (box.isEmpty) return;
    canvas.drawRRect(
      RRect.fromRectAndRadius(box, Radius.circular((radius - inset).clamp(2, 999))),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..color = color,
    );
  }

  @override
  bool shouldRepaint(Liner old) => old.color != color || old.radius != radius || old.inset != inset;
}

/// La plaque émaillée : l'en-tête d'un écran, l'annonce d'un virage.
class Plate extends StatelessWidget {
  const Plate({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.fromLTRB(16, 14, 16, 16),
    this.color,
    this.lineColor,
    this.radius = Shape.plate,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color, lineColor;
  final double radius;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: color ?? context.colors.plate,
      borderRadius: BorderRadius.circular(radius),
    ),
    child: CustomPaint(
      foregroundPainter: Liner(color: lineColor ?? context.colors.plateLine, radius: radius),
      child: Material(
        type: MaterialType.transparency,
        child: IconTheme.merge(
          data: IconThemeData(color: context.colors.onPlate),
          child: DefaultTextStyle.merge(
            style: TextStyle(color: context.colors.onPlate),
            child: Padding(padding: padding, child: child),
          ),
        ),
      ),
    ),
  );
}

/// Une surface posée sur la nappe : ni ombre ni bordure.
class Panel extends StatelessWidget {
  const Panel({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.color,
    this.id,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Color? color;
  final String? id;

  @override
  Widget build(BuildContext context) {
    final panel = Material(
      color: color ?? context.scheme.surfaceContainer,
      borderRadius: BorderRadius.circular(Shape.card),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
    return onTap == null ? panel : Named(id: id, button: true, child: panel);
  }
}

/// Fond un groupe en un seul élément pour un lecteur d'écran, avec un nom stable
/// pour les parcours de test.
class Named extends StatelessWidget {
  const Named({super.key, required this.child, this.id, this.label, this.button = false, this.selected});
  final Widget child;
  final String? id, label;
  final bool button;
  final bool? selected;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(
      identifier: id,
      label: label,
      button: button ? true : null,
      selected: selected,
      child: label == null ? child : ExcludeSemantics(excluding: !button, child: child),
    ),
  );
}

enum Tone { rim, leaf, plain, danger }

/// Le bouton principal : bissap, avec son liseré. Haut de 56 : on l'atteint en marchant.
class EnamelButton extends StatelessWidget {
  const EnamelButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.trailing,
    this.busy = false,
    this.tone = Tone.rim,
    this.height = 56,
    this.id,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final String? trailing;
  final bool busy;
  final Tone tone;
  final double height;
  final String? id;

  @override
  Widget build(BuildContext context) {
    final live = onPressed != null && !busy;
    final (fill, ink) = switch (tone) {
      // Éteint, un bouton reste lisible : il dit ce qu'il fera.
      _ when !live && !busy => (context.colors.track, context.scheme.onSurfaceVariant),
      Tone.rim => (context.scheme.primary, context.scheme.onPrimary),
      Tone.leaf => (context.colors.leaf, context.colors.onLeaf),
      Tone.plain => (context.scheme.surfaceContainerHigh, context.scheme.onSurface),
      Tone.danger => (context.scheme.error, context.scheme.onError),
    };
    const radius = 15.0;
    return Named(
      id: id,
      button: true,
      child: Semantics(
        enabled: live,
        child: Material(
          color: fill,
          borderRadius: BorderRadius.circular(radius),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: !live
                ? null
                : () {
                    Haptics.light();
                    onPressed!();
                  },
            child: CustomPaint(
              foregroundPainter: Liner(color: ink.withValues(alpha: 0.4), radius: radius, inset: 4),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: height, minWidth: 64),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                  child: AnimatedSwitcher(
                    duration: Motion.of(context, Motion.quick),
                    child: busy
                        ? Center(
                            key: const ValueKey('busy'),
                            widthFactor: 1,
                            child: Dots(color: ink),
                          )
                        : Row(
                            key: ValueKey(label),
                            mainAxisSize: MainAxisSize.min,
                            mainAxisAlignment: trailing == null
                                ? MainAxisAlignment.center
                                : MainAxisAlignment.spaceBetween,
                            children: [
                              if (icon != null) ...[
                                Icon(icon, color: ink, size: 22),
                                const SizedBox(width: 10),
                              ],
                              Flexible(
                                child: Text(
                                  label,
                                  textAlign: TextAlign.center,
                                  style: context.text.labelLarge?.copyWith(color: ink, fontSize: 17),
                                ),
                              ),
                              if (trailing != null) ...[
                                const SizedBox(width: 14),
                                Text(trailing!, style: context.code(20, color: ink)),
                              ],
                            ],
                          ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Trois points qui respirent, à la place d'une roue.
class Dots extends StatefulWidget {
  const Dots({super.key, required this.color});
  final Color color;
  @override
  State<Dots> createState() => _DotsState();
}

class _DotsState extends State<Dots> with SingleTickerProviderStateMixin {
  late final _turn = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    Motion.still(context) ? _turn.value = 0.5 : _turn.repeat();
  }

  @override
  void dispose() {
    _turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'En cours',
    child: AnimatedBuilder(
      animation: _turn,
      builder: (_, _) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < 3; i++)
            Container(
              margin: const EdgeInsets.symmetric(horizontal: 3),
              width: 8,
              height: 8,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: widget.color.withValues(alpha: 0.35 + 0.65 * _glow((_turn.value - i * 0.18) % 1)),
              ),
            ),
        ],
      ),
    ),
  );

  static double _glow(double t) => t < 0.5 ? 1 - (t - 0.25).abs() * 4 : 0;
}
