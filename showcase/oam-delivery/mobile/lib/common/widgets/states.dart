import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';
import 'package:oam_delivery/utils/theme/motion.dart';

/// Une ombre à la place exacte de ce qui arrive.
class Bone extends StatefulWidget {
  const Bone({super.key, this.width, this.height = 16, this.round = false});
  final double? width;
  final double height;
  final bool round;
  @override
  State<Bone> createState() => _BoneState();
}

class _BoneState extends State<Bone> with SingleTickerProviderStateMixin {
  late final _breath = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    Motion.still(context) ? _breath.value = 0.5 : _breath.repeat(reverse: true);
  }

  @override
  void dispose() {
    _breath.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
    opacity: Tween(begin: 0.55, end: 1.0).animate(_breath),
    child: Container(
      width: widget.round ? widget.height : widget.width,
      height: widget.height,
      decoration: BoxDecoration(
        color: context.colors.track,
        shape: widget.round ? BoxShape.circle : BoxShape.rectangle,
        borderRadius: widget.round ? null : BorderRadius.circular(8),
      ),
    ),
  );
}

/// Des lignes « cuvette, titre, détail », comme les vraies.
class RowBones extends StatelessWidget {
  const RowBones({super.key, this.rows = 4, this.basin = 76});
  final int rows;
  final double basin;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Lecture en cours',
    child: Column(
      children: [
        for (var i = 0; i < rows; i++)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(
              children: [
                Bone(height: basin, round: true),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Bone(width: 150.0 + (i % 3) * 24, height: 18),
                      const SizedBox(height: 10),
                      Bone(width: 110.0 + (i % 2) * 40, height: 13),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    ),
  );
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.motif, required this.title, this.text, this.action});
  final String motif, title;
  final String? text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          MotifBasin(motif, size: 116),
          const SizedBox(height: 18),
          Semantics(
            header: true,
            child: Text(title, textAlign: TextAlign.center, style: context.sign(21)),
          ),
          if (text != null) ...[
            const SizedBox(height: 8),
            Text(
              text!,
              textAlign: TextAlign.center,
              style: context.text.bodyLarge?.copyWith(color: context.scheme.onSurfaceVariant),
            ),
          ],
          if (action != null) ...[const SizedBox(height: 20), action!],
        ],
      ),
    ),
  );
}

class FailureState extends StatelessWidget {
  const FailureState(this.failure, {super.key, required this.onRetry});
  final Exception failure;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => EmptyState(
    motif: failure is OfflineException ? 'milk' : 'onion',
    title: failure is OfflineException ? 'Pas de réseau' : 'La lecture a échoué',
    text: failure is OfflineException
        ? 'Rien n’est encore gardé sur ce téléphone pour cet écran.'
        : failure is ApiException
        ? '$failure'
        : 'Réessayez dans un instant.',
    action: OutlinedButton.icon(
      onPressed: onRetry,
      icon: const Icon(IconsaxPlusLinear.refresh, size: 20),
      label: const Text('Réessayer'),
    ),
  );
}

/// Montre une lecture : son ombre, son échec, ou elle-même.
class LoadView<T extends Object> extends StatelessWidget {
  const LoadView(this.load, {super.key, required this.builder, this.bones});
  final Load<T> load;
  final Widget Function(T value) builder;
  final Widget? bones;

  @override
  Widget build(BuildContext context) => Obx(() {
    final value = load.value.value;
    final failure = load.failure.value;
    if (value != null) return builder(value);
    if (failure != null) return FailureState(failure, onRetry: load.call);
    return bones ??
        const Padding(
          padding: EdgeInsets.symmetric(horizontal: Shape.page),
          child: RowBones(),
        );
  });
}

/// Le réseau est parti : on le dit, avec l'âge de ce qui est affiché.
class OfflineBar extends StatelessWidget {
  const OfflineBar({super.key, this.staleSince});
  final DateTime? staleSince;

  @override
  Widget build(BuildContext context) => Obx(() {
    final off = !Api.to.reachable.value;
    return AnimatedSize(
      duration: Motion.of(context, Motion.normal),
      curve: Motion.curve,
      alignment: Alignment.topCenter,
      child: !off
          ? const SizedBox(width: double.infinity)
          : Semantics(
              liveRegion: true,
              identifier: 'offline',
              child: Container(
                width: double.infinity,
                margin: const EdgeInsets.fromLTRB(8, 6, 8, 0),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
                decoration: BoxDecoration(
                  color: context.colors.claySoft,
                  borderRadius: BorderRadius.circular(Shape.control),
                ),
                child: Row(
                  children: [
                    Icon(IconsaxPlusLinear.wifi_square, size: 19, color: context.colors.clay),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        staleSince == null
                            ? 'Hors connexion. L’application réessaie.'
                            : 'Hors connexion. Dernière lecture à ${clock(staleSince!)}.',
                        style: context.text.labelMedium?.copyWith(color: context.colors.clay),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  });
}

/// Un message bref, pour ce qui ne tient à aucun champ.
void tell(BuildContext context, String text, {String? action, VoidCallback? onAction}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Semantics(liveRegion: true, child: Text(text)),
        duration: Duration(seconds: action == null ? 3 : 6),
        action: action == null ? null : SnackBarAction(label: action, onPressed: onAction!),
      ),
    );
}
