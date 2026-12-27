import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/data/services/outbox.dart';
import 'package:oam_delivery/data/services/tracker.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Ce qui ne va pas, et ce qu'on peut y faire : étapes en attente, étape
/// refusée, GPS muet.
class CourierNotices extends StatelessWidget {
  const CourierNotices({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final waiting = Outbox.to.waiting.length;
    final refused = Outbox.to.refused.value;
    final gps = Tracker.to.simulated.value ? null : Tracker.to.problem.value;
    return Column(
      children: [
        if (waiting > 0)
          _Notice(
            id: 'outbox',
            icon: IconsaxPlusLinear.timer_1,
            text:
                '${plural(waiting, 'étape attend', 'étapes attendent')} le réseau. Continuez, tout partira seul.',
          ),
        if (refused != null)
          _Notice(
            id: 'outbox-refused',
            icon: IconsaxPlusLinear.warning_2,
            text: refused,
            action: 'Compris',
            onAction: () => Outbox.to.refused.value = null,
          ),
        if (gps != null)
          _Notice(
            id: 'gps',
            icon: IconsaxPlusLinear.gps_slash,
            text: gps.message,
            action: gps.settings ? 'Réglages' : 'Réessayer',
            onAction: () async {
              if (gps.settings) await Gps.to.openSettings();
              await Tracker.to.listen();
            },
          ),
      ],
    );
  });
}

class _Notice extends StatelessWidget {
  const _Notice({required this.id, required this.icon, required this.text, this.action, this.onAction});
  final String id, text;
  final IconData icon;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    identifier: 'notice-$id',
    child: Container(
      margin: const EdgeInsets.fromLTRB(8, 6, 8, 0),
      padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
      constraints: const BoxConstraints(minHeight: 48),
      decoration: BoxDecoration(
        color: context.colors.claySoft,
        borderRadius: BorderRadius.circular(Shape.control),
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: context.colors.clay),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: context.text.labelMedium?.copyWith(color: context.colors.clay)),
          ),
          if (action != null)
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(foregroundColor: context.colors.clay),
              child: Text(action!),
            ),
        ],
      ),
    ),
  );
}
