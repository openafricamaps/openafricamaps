// mobile-designer-v2 · hook_text.dart
// Titre d'accroche mot par mot (HookTitle), Reveal, HeroIntro (titre, phrase, bouton en dernier).
// Dépendances : aucune. Emplacement dans le kit : lib/common/widgets/. Analysé avec flutter analyze (Flutter 3.47) et testé.

import 'dart:async';

import 'package:flutter/material.dart';

import 'package:openafricamaps_mobile/utils/theme/motion_personality.dart';

/// Titre d'accroche qui entre MOT PAR MOT : fondu + léger glissement vers le haut, en cascade.
/// Durée et courbes viennent de la personnalité du mouvement ; instantané si « Réduire les animations ».
/// Les mots de `emphasis` passent en gras (jamais en couleur : l'accent est réservé à l'interactif).
class HookTitle extends StatefulWidget {
  const HookTitle(
    this.text, {
    super.key,
    this.style,
    this.textAlign = TextAlign.start,
    this.delay = Duration.zero,
    this.emphasis = const {},
  });

  final String text;
  final TextStyle? style;
  final TextAlign textAlign;
  final Duration delay;
  final Set<String> emphasis;

  /// Durée totale de l'animation (pour caler les éléments suivants).
  static Duration totalDuration(MotionTheme m, String text) =>
      m.complex + m.stagger * text.split(' ').length.clamp(1, 12);

  @override
  State<HookTitle> createState() => _HookTitleState();
}

class _HookTitleState extends State<HookTitle> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this);
  Timer? _timer;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.value = 1;
      return;
    }
    _c.duration = HookTitle.totalDuration(MotionTheme.of(context), widget.text);
    _timer = Timer(widget.delay, () {
      if (mounted) _c.forward();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = MotionTheme.of(context);
    final base = widget.style ?? Theme.of(context).textTheme.headlineMedium!;
    final words = widget.text.split(' ');
    final total = HookTitle.totalDuration(m, widget.text).inMilliseconds;
    final align = switch (widget.textAlign) {
      TextAlign.center => WrapAlignment.center,
      TextAlign.end || TextAlign.right => WrapAlignment.end,
      _ => WrapAlignment.start,
    };

    return Semantics(
      header: true,
      label: widget.text,
      child: ExcludeSemantics(
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) => Wrap(
            alignment: align,
            spacing: (base.fontSize ?? 28) * 0.26,
            children: [
              for (var i = 0; i < words.length; i++)
                () {
                  final start = (m.stagger.inMilliseconds * i.clamp(0, 11)) / total;
                  final end = (start + m.complex.inMilliseconds / total).clamp(0.0, 1.0);
                  final t = Interval(start, end, curve: m.enter).transform(_c.value).clamp(0.0, 1.0);
                  final color = (base.color ?? Theme.of(context).colorScheme.onSurface);
                  final bold = widget.emphasis.contains(words[i].replaceAll(RegExp(r'[^\p{L}\p{N}]', unicode: true), ''));
                  return Transform.translate(
                    offset: Offset(0, (1 - t) * m.travel * 1.5),
                    // alpha animée dans la couleur du texte : pas de calque `saveLayer` coûteux
                    child: Text(words[i], style: base.copyWith(color: color.withValues(alpha: t), fontWeight: bold ? FontWeight.w800 : null)),
                  );
                }(),
            ],
          ),
        ),
      ),
    );
  }
}

/// Fait entrer n'importe quel élément (phrase d'accroche, bouton, visuel) : fondu + glissement, après un délai.
class Reveal extends StatefulWidget {
  const Reveal({super.key, required this.child, this.delay = Duration.zero});
  final Widget child;
  final Duration delay;

  @override
  State<Reveal> createState() => _RevealState();
}

class _RevealState extends State<Reveal> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this);
  Timer? _timer;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    final m = MotionTheme.of(context);
    if (MediaQuery.disableAnimationsOf(context)) {
      _c.value = 1;
      return;
    }
    _c.duration = m.normal;
    _timer = Timer(widget.delay, () {
      if (mounted) _c.forward();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = MotionTheme.of(context);
    final curve = CurvedAnimation(parent: _c, curve: m.enter);
    return FadeTransition(
      opacity: curve,
      child: AnimatedBuilder(
        animation: curve,
        builder: (_, child) => Transform.translate(offset: Offset(0, (1 - curve.value) * m.travel), child: child),
        child: widget.child,
      ),
    );
  }
}

/// En-tête d'un écran « hero » : titre d'accroche → phrase d'appui → bouton, en cascade.
/// Le bouton arrive EN DERNIER : l'attention se pose dessus quand l'écran est stable.
class HeroIntro extends StatelessWidget {
  const HeroIntro({super.key, required this.title, required this.hook, required this.cta, this.emphasis = const {}, this.align = TextAlign.start});
  final String title, hook;
  final Widget cta;
  final Set<String> emphasis;
  final TextAlign align;

  @override
  Widget build(BuildContext context) {
    final m = MotionTheme.of(context);
    final text = Theme.of(context).textTheme;
    final titleTime = HookTitle.totalDuration(m, title);
    return Column(
      crossAxisAlignment: align == TextAlign.center ? CrossAxisAlignment.center : CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        HookTitle(title, style: text.displaySmall, textAlign: align, emphasis: emphasis),
        const SizedBox(height: 16),
        Reveal(
          delay: titleTime * 0.6,
          child: Text(hook, style: text.bodyLarge?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant), textAlign: align),
        ),
        const SizedBox(height: 32),
        Reveal(delay: titleTime, child: cta),
      ],
    );
  }
}
