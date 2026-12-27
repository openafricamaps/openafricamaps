import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/features/account/sign_in.dart';
import 'package:oam_delivery/features/checkout/quote_view.dart';
import 'package:oam_delivery/features/checkout/spot_line.dart';
import 'package:oam_delivery/features/orders/order_screen.dart';
import 'package:oam_delivery/features/orders/orders_controller.dart';
import 'package:oam_delivery/utils/device/haptics.dart';
import 'package:oam_delivery/utils/format.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Un colis ou une marchandise, d'un point à un autre.
class ParcelController extends GetxController {
  static ParcelController get to => Get.find();

  final from = Rxn<Spot>();
  final towards = Rxn<Spot>();
  final size = SizeClass.small.obs;
  final senderPays = true.obs;
  final contents = TextEditingController();
  final name = TextEditingController();
  final phone = TextEditingController();

  /// Au-delà d'un sac, le serveur parle de marchandise.
  bool get goods => size.value.index >= SizeClass.large.index;

  late final quote = QuoteAsk(() {
    final start = from.value, end = towards.value;
    if (start == null || end == null || Api.to.me.value == null) return null;
    return OrdersRepository.quoteParcel(goods: goods, pickup: start, dropoff: end, size: size.value);
  });

  @override
  void onInit() {
    super.onInit();
    everAll([from, towards, size, Api.to.me], (_) => quote());
  }

  @override
  void onClose() {
    contents.dispose();
    name.dispose();
    phone.dispose();
    super.onClose();
  }

  void reset() {
    from.value = null;
    towards.value = null;
    contents.clear();
    name.clear();
    phone.clear();
  }
}

const _motifs = {
  SizeClass.small: 'parcel',
  SizeClass.medium: 'carton',
  SizeClass.large: 'sacks',
  SizeClass.bulky: 'fridge',
  SizeClass.freight: 'cement',
};

class ParcelScreen extends StatefulWidget {
  const ParcelScreen({super.key});
  @override
  State<ParcelScreen> createState() => _ParcelScreenState();
}

class _ParcelScreenState extends State<ParcelScreen> {
  final _parcel = ParcelController.to;
  bool _sending = false;
  ApiException? _refusal;

  String? _errorOf(String field) =>
      _refusal?.field != null && _refusal!.field!.endsWith(field) ? _refusal!.message : null;

  Future<void> _send() async {
    final option = _parcel.quote.option;
    if (option == null) return;
    setState(() {
      _sending = true;
      _refusal = null;
    });
    final hasRecipient = _parcel.name.text.trim().isNotEmpty || _parcel.phone.text.trim().isNotEmpty;
    try {
      final order = await OrdersRepository.create(
        option.id,
        recipient: hasRecipient ? (name: _parcel.name.text, phone: _parcel.phone.text) : null,
        contents: _parcel.contents.text.trim(),
        senderPays: _parcel.senderPays.value,
      );
      await Haptics.success();
      OrdersController.to.put(order);
      _parcel.reset();
      if (mounted) unawaited(go<void>(context, OrderScreen(id: order.id, order: order)));
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _refusal = error);
      tell(context, error.message);
      if (error.status == 409) unawaited(_parcel.quote());
    } on OfflineException {
      if (mounted) tell(context, 'Pas de réseau. Touchez encore : l’envoi ne partira pas deux fois.');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final option = _parcel.quote.option;
    final signedIn = Api.to.me.value != null;
    return AppPage(
      back: false,
      title: 'Envoyer',
      footer: signedIn
          ? EnamelButton(
              id: 'parcel-send',
              label: 'Appeler un livreur',
              trailing: option == null ? null : francs(option.total),
              busy: _sending,
              onPressed: option == null || _parcel.quote.busy.value ? null : _send,
            )
          : EnamelButton(
              id: 'parcel-sign-in',
              label: 'Entrer pour envoyer',
              onPressed: () => ensureSignedIn(context),
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(Shape.page, 0, Shape.page, 20),
        children: [
          const SectionTitle('Quelle taille\u00a0?', top: 20),
          for (final size in SizeClass.values)
            _SizeRow(
              size,
              chosen: _parcel.size.value == size,
              onTap: () {
                Haptics.select();
                _parcel.size.value = size;
              },
            ),
          const SectionTitle('Le trajet'),
          SpotLine(
            id: 'parcel-from',
            title: 'Prendre où\u00a0?',
            motif: 'parcel',
            spot: _parcel.from.value,
            onChanged: (spot) => _parcel.from.value = spot,
          ),
          const SizedBox(height: 8),
          SpotLine(
            id: 'parcel-to',
            title: 'Remettre où\u00a0?',
            spot: _parcel.towards.value,
            onChanged: (spot) => _parcel.towards.value = spot,
          ),
          const SectionTitle('Ce que c’est'),
          LabeledField(
            id: 'parcel-contents',
            label: 'Contenu',
            hint: 'Un sac de vêtements, dix sacs de ciment…',
            controller: _parcel.contents,
            error: _errorOf('contents'),
            maxLength: 200,
          ),
          const SectionTitle('Qui reçoit\u00a0?', top: 10),
          LabeledField(
            id: 'parcel-name',
            label: 'Nom (vide si c’est vous)',
            controller: _parcel.name,
            kind: FieldKind.name,
            error: _errorOf('name'),
            maxLength: 80,
          ),
          LabeledField(
            id: 'parcel-phone',
            label: 'Téléphone',
            controller: _parcel.phone,
            kind: FieldKind.phone,
            hint: '76 12 34 56',
            error: _errorOf('phone'),
            last: true,
          ),
          Text('Qui paie le livreur\u00a0?', style: context.text.labelMedium),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              Pill(
                id: 'payer-sender',
                label: 'Moi, au départ',
                selected: _parcel.senderPays.value,
                onTap: () => _parcel.senderPays.value = true,
              ),
              Pill(
                id: 'payer-recipient',
                label: 'La personne qui reçoit',
                selected: !_parcel.senderPays.value,
                onTap: () => _parcel.senderPays.value = false,
              ),
            ],
          ),
          const SectionTitle('Le prix'),
          QuoteView(
            _parcel.quote,
            waiting: !signedIn && _parcel.from.value != null && _parcel.towards.value != null
                ? 'Entrez dans votre compte pour voir le prix.'
                : 'Choisissez le départ et l’arrivée : le prix s’affichera ici.',
          ),
        ],
      ),
    );
  });
}

class _SizeRow extends StatelessWidget {
  const _SizeRow(this.size, {required this.chosen, required this.onTap});
  final SizeClass size;
  final bool chosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Named(
    id: 'size-${size.name}',
    button: true,
    selected: chosen,
    child: Material(
      color: chosen ? context.scheme.primaryContainer : Colors.transparent,
      borderRadius: BorderRadius.circular(Shape.control),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
          child: Row(
            children: [
              MotifBasin(_motifs[size]!, size: 46, dim: !chosen),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      size.label,
                      style: context.text.titleMedium?.copyWith(
                        color: chosen ? context.scheme.onPrimaryContainer : null,
                      ),
                    ),
                    Text(
                      size.hint,
                      style: context.text.bodySmall?.copyWith(
                        color: chosen ? context.scheme.onPrimaryContainer : context.scheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
