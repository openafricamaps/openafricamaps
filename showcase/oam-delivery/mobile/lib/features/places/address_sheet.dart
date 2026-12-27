import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:oam_delivery/common/go.dart';
import 'package:oam_delivery/common/load.dart';
import 'package:oam_delivery/common/widgets/app_page.dart';
import 'package:oam_delivery/common/widgets/basin.dart';
import 'package:oam_delivery/common/widgets/enamel.dart';
import 'package:oam_delivery/common/widgets/fields.dart';
import 'package:oam_delivery/common/widgets/states.dart';
import 'package:oam_delivery/data/models/models.dart';
import 'package:oam_delivery/data/repositories/orders.dart';
import 'package:oam_delivery/data/repositories/places.dart';
import 'package:oam_delivery/data/services/api.dart';
import 'package:oam_delivery/data/services/gps.dart';
import 'package:oam_delivery/features/places/place_picker.dart';
import 'package:oam_delivery/utils/theme/design_tokens.dart';

/// Les adresses gardées par la personne.
class AddressBook extends GetxService {
  static AddressBook get to => Get.find();
  final load = Load<List<Address>>(OrdersRepository.addresses);

  @override
  void onInit() {
    super.onInit();
    ever(Api.to.me, (_) => _refresh());
    _refresh();
  }

  void _refresh() {
    load.clear();
    if (Api.to.me.value?.role == Role.client) load();
  }
}

/// « Où ? » : une adresse gardée, ici, ou un point sur la carte.
Future<Spot?> chooseSpot(BuildContext context, {required String title}) async {
  final signedIn = Api.to.me.value != null;
  final chosen = await openSheet<Object>(
    context,
    title: title,
    builder: (context) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _Here(),
        _Line(
          id: 'spot-map',
          leading: Icon(IconsaxPlusLinear.map_1, color: context.scheme.primary),
          title: 'Chercher ou montrer sur la carte',
          onTap: () => Navigator.pop(context, 'map'),
        ),
        if (signedIn)
          Obx(
            () => Column(
              children: [
                for (final address in AddressBook.to.load.value.value ?? const <Address>[])
                  _Line(
                    id: 'spot-${slug(address.label)}',
                    leading: const MotifBasin('door', size: 40),
                    title: address.label,
                    detail: address.place.around,
                    onTap: () => Navigator.pop(
                      context,
                      Spot(
                        Place(
                          point: address.place.point,
                          label: address.label,
                          area: address.place.area,
                          landmark: address.place.landmark,
                          plusCode: address.place.plusCode,
                        ),
                        note: address.note,
                      ),
                    ),
                  ),
              ],
            ),
          ),
      ],
    ),
  );
  if (chosen is Spot) return chosen;
  if (chosen == 'map' && context.mounted) return go<Spot>(context, PlacePicker(title: title));
  return null;
}

/// Garde une adresse de plus, avec le nom que la personne lui donne.
Future<void> addAddress(BuildContext context) async {
  final spot = await go<Spot>(context, const PlacePicker(title: 'Nouvelle adresse'));
  if (spot == null || !context.mounted) return;
  final label = TextEditingController();
  final name = await openSheet<String>(
    context,
    title: 'Comment l’appeler\u00a0?',
    builder: (context) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LabeledField(
          id: 'address-label',
          label: 'Nom de l’adresse',
          controller: label,
          hint: 'Maison, bureau, chez Tantie…',
          last: true,
          maxLength: 40,
        ),
        EnamelButton(
          id: 'address-save',
          label: 'Garder',
          onPressed: () => Navigator.pop(context, label.text),
        ),
      ],
    ),
  );
  if (name == null) return;
  try {
    await OrdersRepository.keepAddress(name, spot);
    await AddressBook.to.load();
    if (context.mounted) tell(context, 'Adresse gardée.');
  } on Exception catch (error) {
    if (context.mounted) tell(context, '$error');
  }
}

class _Here extends StatefulWidget {
  const _Here();
  @override
  State<_Here> createState() => _HereState();
}

class _HereState extends State<_Here> {
  bool _busy = false;
  GpsException? _problem;
  String? _failure;

  Future<void> _find() async {
    setState(() {
      _busy = true;
      _problem = null;
      _failure = null;
    });
    try {
      final place = await PlacesRepository.to.describe(await Gps.to.here());
      if (mounted) Navigator.pop(context, Spot(place));
    } on GpsException catch (error) {
      setState(() => _problem = error);
    } on Exception catch (error) {
      setState(() => _failure = '$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      _Line(
        id: 'spot-here',
        leading: _busy
            ? Dots(color: context.scheme.primary)
            : Icon(IconsaxPlusLinear.gps, color: context.scheme.primary),
        title: 'Là où je suis',
        detail: _problem?.message ?? _failure,
        alert: _problem != null || _failure != null,
        onTap: _busy ? null : _find,
      ),
      if (_problem?.settings ?? false)
        TextButton(onPressed: Gps.to.openSettings, child: const Text('Ouvrir les réglages')),
    ],
  );
}

class _Line extends StatelessWidget {
  const _Line({
    required this.leading,
    required this.title,
    required this.onTap,
    this.detail,
    this.id,
    this.alert = false,
  });
  final Widget leading;
  final String title;
  final String? detail, id;
  final VoidCallback? onTap;
  final bool alert;

  @override
  Widget build(BuildContext context) => Named(
    id: id,
    button: true,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(Shape.control),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 60),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
          child: Row(
            children: [
              SizedBox(width: 48, child: Center(child: leading)),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(title, style: context.text.titleSmall),
                    if (detail != null)
                      Text(
                        detail!,
                        style: context.text.bodySmall?.copyWith(
                          color: alert ? context.scheme.error : context.scheme.onSurfaceVariant,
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
