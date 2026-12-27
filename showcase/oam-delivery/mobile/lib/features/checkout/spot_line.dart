import 'package:flutter/material.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/features/places/address_sheet.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Un bout du trajet, dit comme on le dirait au téléphone.
class SpotLine extends StatelessWidget {
  const SpotLine({
    super.key,
    required this.id,
    required this.title,
    required this.spot,
    required this.onChanged,
    this.motif = 'door',
    this.empty = 'Choisir un lieu',
  });
  final String id, title, motif, empty;
  final Spot? spot;
  final ValueChanged<Spot> onChanged;

  @override
  Widget build(BuildContext context) {
    final soft = context.scheme.onSurfaceVariant;
    final place = spot?.place;
    return Panel(
      id: id,
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
      onTap: () async {
        final next = await chooseSpot(context, title: title);
        if (next != null) onChanged(next);
      },
      child: Row(
        children: [
          MotifBasin(motif, size: 52, dim: place == null),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: context.text.labelMedium?.copyWith(color: soft)),
                const SizedBox(height: 2),
                Text(
                  place?.label ?? empty,
                  style: context.text.titleMedium?.copyWith(
                    color: place == null ? context.scheme.primary : null,
                  ),
                ),
                if (place != null && place.detail.isNotEmpty)
                  Text(place.detail, style: context.text.bodySmall?.copyWith(color: soft)),
                if (spot?.note case final note?)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('«\u00a0$note\u00a0»', style: context.text.bodyMedium),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Icon(IconsaxPlusLinear.edit_2, size: 20, color: soft),
        ],
      ),
    );
  }
}
