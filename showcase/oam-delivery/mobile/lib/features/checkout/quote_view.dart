import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Un prix demandé au serveur, redemandé dès que quelque chose change.
class QuoteAsk {
  QuoteAsk(this._ask);

  /// Null : il manque encore quelque chose pour demander.
  final Future<Quote>? Function() _ask;

  final quote = Rxn<Quote>();
  final failure = Rxn<Exception>();
  final busy = false.obs;

  /// Le véhicule choisi, s'il y en a plusieurs.
  final vehicle = Rxn<VehicleKind>();
  int _turn = 0;

  QuoteOption? get option {
    final options = quote.value?.options ?? const <QuoteOption>[];
    return options.where((one) => one.vehicle == vehicle.value).firstOrNull ?? options.firstOrNull;
  }

  Future<void> call() async {
    final turn = ++_turn;
    failure.value = null;
    final asked = _ask();
    if (asked == null) {
      quote.value = null;
      busy.value = false;
      return;
    }
    busy.value = true;
    try {
      final next = await asked;
      if (turn == _turn) quote.value = next;
    } on Exception catch (error) {
      if (turn != _turn) return;
      quote.value = null;
      failure.value = error;
    } finally {
      if (turn == _turn) busy.value = false;
    }
  }
}

/// Le prix, ligne par ligne, avant de commander.
class QuoteView extends StatelessWidget {
  const QuoteView(this.ask, {super.key, this.waiting = 'Le prix s’affiche dès que tout est rempli.'});
  final QuoteAsk ask;
  final String waiting;

  @override
  Widget build(BuildContext context) => Obx(() {
    final quote = ask.quote.value;
    final option = ask.option;
    final failure = ask.failure.value;
    if (failure != null) {
      return Semantics(
        liveRegion: true,
        identifier: 'quote-failure',
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
          decoration: BoxDecoration(
            color: context.colors.claySoft,
            borderRadius: BorderRadius.circular(Shape.card),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('$failure', style: context.text.titleSmall?.copyWith(color: context.colors.clay)),
              if (failure is OfflineException || (failure is ApiException && failure.status >= 500))
                TextButton.icon(
                  onPressed: ask.call,
                  style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: context.colors.clay),
                  icon: const Icon(IconsaxPlusLinear.refresh, size: 19),
                  label: const Text('Réessayer'),
                ),
            ],
          ),
        ),
      );
    }
    if (quote == null || option == null) {
      return ask.busy.value
          ? const Column(children: [_Bones(width: 150), _Bones(width: 120), _Bones(width: 90)])
          : Text(waiting, style: context.text.bodyMedium);
    }
    final soft = context.scheme.onSurfaceVariant;
    return AnimatedOpacity(
      opacity: ask.busy.value ? 0.5 : 1,
      duration: const Duration(milliseconds: 140),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (quote.options.length > 1)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final one in quote.options)
                    Expanded(
                      child: Named(
                        id: 'option-${one.vehicle.name}',
                        button: true,
                        selected: one.id == option.id,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(Shape.control),
                          onTap: () {
                            Haptics.select();
                            ask.vehicle.value = one.vehicle;
                          },
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Column(
                              children: [
                                MotifBasin(one.vehicle.name, size: 68, dim: one.id != option.id),
                                const SizedBox(height: 6),
                                Text(
                                  one.vehicle.label,
                                  style: context.text.labelMedium?.copyWith(
                                    color: one.id == option.id ? context.scheme.primary : soft,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Text(francs(one.fee), style: context.code(18)),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          _Line(
            icon: IconsaxPlusLinear.routing,
            label: '${distance(option.distanceMeters)}, ${minutes(option.durationSeconds)} de route',
            soft: true,
          ),
          if (option.carRoute)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                'Trajet calculé pour une voiture : ce véhicule prendra peut-être un autre chemin.',
                style: context.text.bodySmall?.copyWith(color: soft),
              ),
            ),
          if (quote.itemsTotal > 0) _Line(label: 'Articles', amount: quote.itemsTotal),
          for (final line in option.feeLines) _Line(label: line.label, amount: line.amount),
          const SizedBox(height: 8),
          Semantics(
            identifier: 'quote-total',
            child: MergeSemantics(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('À payer', style: context.sign(18.5)),
                        const SizedBox(height: 2),
                        Text('En espèces, au livreur', style: context.text.bodySmall?.copyWith(color: soft)),
                      ],
                    ),
                  ),
                  Text(francs(option.total), style: context.code(34, color: context.scheme.primary)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  });
}

class _Line extends StatelessWidget {
  const _Line({required this.label, this.amount, this.icon, this.soft = false});
  final String label;
  final int? amount;
  final IconData? icon;
  final bool soft;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      children: [
        if (icon != null) ...[
          Icon(icon, size: 19, color: context.scheme.onSurfaceVariant),
          const SizedBox(width: 8),
        ],
        Expanded(
          child: Text(
            label,
            style: context.text.bodyLarge?.copyWith(color: soft ? context.scheme.onSurfaceVariant : null),
          ),
        ),
        if (amount != null) Text(francs(amount!), style: context.code(18.5)),
      ],
    ),
  );
}

class _Bones extends StatelessWidget {
  const _Bones({required this.width});
  final double width;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Bone(width: width, height: 17),
        const Bone(width: 64, height: 17),
      ],
    ),
  );
}
